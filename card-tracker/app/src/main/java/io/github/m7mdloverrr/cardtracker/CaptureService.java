package io.github.m7mdloverrr.cardtracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import java.nio.ByteBuffer;
import java.util.List;

public class CaptureService extends Service {
    static final String EXTRA_CODE = "code", EXTRA_DATA = "data", ACTION_STOP = "stop";
    static volatile boolean running;
    private static final int CAPTURE_W = 720;
    private static final long INTERVAL_MS = 300;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Detector detector = new Detector();
    private final Tracker tracker = new Tracker();
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private Overlay overlay;
    private int capW, capH, screenW;
    private long last;
    private int[] px;
    private byte[] bytes;

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (projection != null) return START_NOT_STICKY;
        Notification n = notification();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(1, n);

        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        Intent data = intent.getParcelableExtra(EXTRA_DATA);
        try {
            projection = mpm.getMediaProjection(intent.getIntExtra(EXTRA_CODE, 0), data);
        } catch (Exception e) {
            projection = null;
        }
        if (projection == null) { stopSelf(); return START_NOT_STICKY; }
        projection.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { stopSelf(); }
        }, main);

        DisplayMetrics dm = new DisplayMetrics();
        ((WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(dm);
        screenW = dm.widthPixels;
        capW = Math.min(CAPTURE_W, dm.widthPixels);
        capH = Math.round(dm.heightPixels * capW / (float) dm.widthPixels);
        px = new int[capW * capH];

        thread = new HandlerThread("cards");
        thread.start();
        Handler worker = new Handler(thread.getLooper());
        reader = ImageReader.newInstance(capW, capH, PixelFormat.RGBA_8888, 2);
        reader.setOnImageAvailableListener(r -> {
            Image img = null;
            try {
                img = r.acquireLatestImage();
                if (img == null) return;
                long now = SystemClock.uptimeMillis();
                if (now - last < INTERVAL_MS) return;
                last = now;
                process(img);
            } catch (Exception ignored) {
            } finally {
                if (img != null) img.close();
            }
        }, worker);
        display = projection.createVirtualDisplay("cards", capW, capH, Math.max(1, dm.densityDpi * capW / dm.widthPixels),
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, worker);

        overlay = new Overlay(this, tracker, this::stopSelf);
        overlay.show();
        running = true;
        return START_NOT_STICKY;
    }

    private void process(Image img) {
        Image.Plane plane = img.getPlanes()[0];
        ByteBuffer buf = plane.getBuffer();
        int ps = plane.getPixelStride(), rs = plane.getRowStride();
        int w = Math.min(capW, img.getWidth()), h = Math.min(capH, img.getHeight());
        if (bytes == null || bytes.length < buf.remaining()) bytes = new byte[buf.remaining()];
        int len = buf.remaining();
        buf.get(bytes, 0, len);
        long sum = 0;
        for (int y = 0; y < h; y++) {
            int o = y * rs, row = y * w;
            for (int x = 0; x < w; x++, o += ps) {
                if (o + 2 >= len) break;
                int r = bytes[o] & 255, g = bytes[o + 1] & 255, b = bytes[o + 2] & 255;
                px[row + x] = 0xFF000000 | (r << 16) | (g << 8) | b;
                if ((x & 15) == 0) sum += r + g + b;
            }
        }
        boolean dark = sum / Math.max(1, (w / 16) * h * 3) < 6;
        int[] mask = overlay == null ? null : overlay.screenRect();
        if (mask != null) {
            float f = w / (float) screenW;
            mask = new int[]{(int) (mask[0] * f) - 2, (int) (mask[1] * f) - 2, (int) (mask[2] * f) + 2, (int) (mask[3] * f) + 2};
        }
        List<Detector.Card> cards = detector.detect(px, w, h, mask);
        boolean changed = tracker.update(cards, h);
        int seen = cards.size();
        main.post(() -> { if (overlay != null) overlay.refresh(seen, dark, changed); });
    }

    private Notification notification() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel("watch", "مراقبة الورق", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "watch");
        } else {
            b = new Notification.Builder(this);
        }
        int fl = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, CaptureService.class).setAction(ACTION_STOP), fl);
        PendingIntent open = PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class), fl);
        return b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("عداد الورق شغال")
                .setContentText("عم يراقب الأوراق المكشوفة")
                .setContentIntent(open)
                .addAction(0, "إيقاف", stop)
                .setOngoing(true)
                .build();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (overlay != null) { overlay.hide(); overlay = null; }
        if (display != null) display.release();
        if (reader != null) reader.close();
        if (projection != null) projection.stop();
        if (thread != null) thread.quitSafely();
        projection = null;
        super.onDestroy();
    }
}

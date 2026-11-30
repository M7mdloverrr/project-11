package io.github.m7mdloverrr.cardtracker;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final int REQ_CAPTURE = 1;
    private Button overlayBtn, startBtn, stopBtn;
    private TextView learnText;
    private Button teachBtn;

    static Learner learner(android.content.Context c) {
        return Learner.get(new java.io.File(c.getFilesDir(), "learned.bin"));
    }

    static Unknowns unknowns(android.content.Context c) {
        return Unknowns.get(new java.io.File(c.getFilesDir(), "unknown"));
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setBackgroundColor(Color.parseColor("#101418"));
        int p = dp(20);
        root.setPadding(p, dp(36), p, p);

        TextView title = text("عداد الورق ♠♥♦♣", 26, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        root.addView(title);

        root.addView(text("التطبيق يراقب الشاشة أثناء اللعب ويطلع لك لوحة صغيرة فوق اللعبة:\n"
                + "• جدول مرتب: كل ورقة بتظهر بمحلها بس لما تنلعب\n"
                + "• الرقم الأصفر جنب كل نوع = كم ورقة نزلت منه\n"
                + "• زر «سهل» = بس العدد لكل نوع بدون جدول\n"
                + "• ورق إيدك والورق المكشوف (الختيار/البنات) ما بيظهر\n\n"
                + "بيبدأ من جديد لحاله لما توزع ورق جديد، وفيك تضغط ↺ لتصفّر.", 16, Color.parseColor("#CFD8DC")));

        overlayBtn = button("1) اسمح بالظهور فوق التطبيقات", v -> openOverlaySettings());
        startBtn = button("2) ابدأ المراقبة", v -> start());
        stopBtn = button("إيقاف", v -> {
            startService(new Intent(this, CaptureService.class).setAction(CaptureService.ACTION_STOP));
            refresh();
        });
        root.addView(overlayBtn);
        root.addView(startBtn);
        root.addView(stopBtn);
        root.addView(text("\nبعد ما تضغط «ابدأ» اختار «مشاركة الشاشة كاملة» ثم افتح اللعبة.", 14, Color.parseColor("#90A4AE")));

        root.addView(text("\nالتعلّم\n"
                + "التطبيق بيتعلّم لحاله شكل الورق على جوالك وبتصير القراءة أدق مع الوقت. "
                + "القراءة الأساسية ما بتتغيّر، والتعلّم بس بيساعد لما يكون مش متأكد.\n"
                + "وإذا شاف ورقة وما عرفها بيحفظ صورتها، وإنت بتعلّمه عليها من الزر تحت.", 14, Color.parseColor("#CFD8DC")));
        teachBtn = button("", v -> startActivity(new Intent(this, TeachActivity.class)));
        root.addView(teachBtn);
        learnText = text("", 14, Color.parseColor("#FFCA28"));
        root.addView(learnText);
        root.addView(button("مسح التعلّم والبدء من جديد", v -> {
            Learner l = learner(this);
            l.clear();
            l.save();
            refresh();
            Toast.makeText(this, "انمسح التعلّم", Toast.LENGTH_SHORT).show();
        }));

        ScrollView sv = new ScrollView(this);
        sv.addView(root);
        sv.setBackgroundColor(Color.parseColor("#101418"));
        setContentView(sv);
    }

    @Override
    protected void onResume() {
        super.onResume();
        CaptureService.ownScreen = true;
        refresh();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CaptureService.ownScreen = false;
    }

    private void refresh() {
        boolean ok = canOverlay();
        overlayBtn.setText(ok ? "✓ مسموح بالظهور فوق التطبيقات" : "1) اسمح بالظهور فوق التطبيقات");
        overlayBtn.setEnabled(!ok);
        startBtn.setText(CaptureService.running ? "✓ المراقبة شغالة" : "2) ابدأ المراقبة");
        Learner l = learner(this);
        learnText.setText("أشكال تعلّمها لحد هلق: " + l.learned() + " (منها " + l.taught() + " إنت علّمته عليها)");
        teachBtn.setText("علّمني الورق اللي ما عرفته (" + unknowns(this).count() + ")");
    }

    private boolean canOverlay() {
        return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this);
    }

    private void openOverlaySettings() {
        if (Build.VERSION.SDK_INT >= 23) {
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
        }
    }

    private void start() {
        if (!canOverlay()) {
            Toast.makeText(this, "أول شي اسمح بالظهور فوق التطبيقات", Toast.LENGTH_LONG).show();
            openOverlaySettings();
            return;
        }
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 2);
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        startActivityForResult(mpm.createScreenCaptureIntent(), REQ_CAPTURE);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_CAPTURE) return;
        if (res != RESULT_OK || data == null) {
            Toast.makeText(this, "لازم توافق على تسجيل الشاشة", Toast.LENGTH_LONG).show();
            return;
        }
        Intent svc = new Intent(this, CaptureService.class)
                .putExtra(CaptureService.EXTRA_CODE, res)
                .putExtra(CaptureService.EXTRA_DATA, data);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc); else startService(svc);
        Toast.makeText(this, "تمام! افتح اللعبة هلق", Toast.LENGTH_LONG).show();
        moveTaskToBack(true);
    }

    private TextView text(String s, int sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.START);
        t.setPadding(0, dp(8), 0, dp(8));
        return t;
    }

    private Button button(String s, View.OnClickListener l) {
        Button btn = new Button(this);
        btn.setText(s);
        btn.setTextSize(17);
        btn.setAllCaps(false);
        btn.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(10);
        btn.setLayoutParams(lp);
        return btn;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}

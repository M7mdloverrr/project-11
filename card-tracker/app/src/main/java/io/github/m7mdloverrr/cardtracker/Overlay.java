package io.github.m7mdloverrr.cardtracker;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StrikethroughSpan;
import android.text.style.StyleSpan;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Floating, draggable panel listing every card by suit. */
final class Overlay {
    private static final int[] ORDER = {0, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1}; // A K Q J 10 ... 2
    private static final int C_OUT = Color.WHITE, C_MINE = Color.parseColor("#66BB6A"), C_PLAYED = Color.parseColor("#5A6066");

    private final Context ctx;
    private final Tracker tracker;
    private final Runnable onClose;
    private final WindowManager wm;
    private final WindowManager.LayoutParams lp;
    private final LinearLayout root, body;
    private final TextView[] rows = new TextView[4];
    private final TextView status, collapseBtn;
    private boolean shown, collapsed;
    private final int[] loc = new int[2];

    @SuppressLint("ClickableViewAccessibility")
    Overlay(Context ctx, Tracker tracker, Runnable onClose) {
        this.ctx = ctx;
        this.tracker = tracker;
        this.onClose = onClose;
        wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        lp = new WindowManager.LayoutParams(-2, -2, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = dp(4);
        lp.y = dp(28);

        root = new LinearLayout(ctx);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(235, 12, 14, 18));
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), Color.parseColor("#37474F"));
        root.setBackground(bg);
        root.setPadding(dp(6), dp(3), dp(6), dp(5));

        LinearLayout header = new LinearLayout(ctx);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        status = label("✥ ♠♥♦♣", 12, Color.parseColor("#B0BEC5"));
        status.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        header.addView(status);
        header.addView(btn("↺", v -> { tracker.reset(); refresh(-1, false, true); }));
        collapseBtn = btn("–", v -> setCollapsed(!collapsed));
        header.addView(collapseBtn);
        header.addView(btn("✕", v -> onClose.run()));
        root.addView(header);

        body = new LinearLayout(ctx);
        body.setOrientation(LinearLayout.VERTICAL);
        for (int s = 0; s < 4; s++) {
            rows[s] = label("", 13, Color.WHITE);
            rows[s].setTypeface(Typeface.MONOSPACE);
            body.addView(rows[s]);
        }
        root.addView(body);

        View.OnTouchListener drag = new View.OnTouchListener() {
            float sx, sy; int ox, oy; boolean moved;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        sx = e.getRawX(); sy = e.getRawY(); ox = lp.x; oy = lp.y; moved = false; return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (e.getRawX() - sx), dy = (int) (e.getRawY() - sy);
                        if (Math.abs(dx) + Math.abs(dy) > dp(4)) moved = true;
                        lp.x = ox + dx; lp.y = oy + dy;
                        if (shown) wm.updateViewLayout(root, lp);
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved && collapsed) setCollapsed(false);
                        return true;
                }
                return false;
            }
        };
        status.setOnTouchListener(drag);
        body.setOnTouchListener(drag);
        refresh(-1, false, true);
    }

    void show() {
        if (shown) return;
        wm.addView(root, lp);
        shown = true;
    }

    void hide() {
        if (!shown) return;
        wm.removeView(root);
        shown = false;
    }

    /** Panel bounds on screen (x0, y0, x1, y1), or null. */
    int[] screenRect() {
        if (!shown || root.getWidth() == 0) return null;
        root.getLocationOnScreen(loc);
        return new int[]{loc[0], loc[1], loc[0] + root.getWidth(), loc[1] + root.getHeight()};
    }

    private void setCollapsed(boolean c) {
        collapsed = c;
        body.setVisibility(c ? View.GONE : View.VISIBLE);
        collapseBtn.setText(c ? "+" : "–");
    }

    void refresh(int seen, boolean dark, boolean changed) {
        if (dark) status.setText("✥ الشاشة سوداء؟");
        else status.setText("✥ نزل " + tracker.count(Tracker.PLAYED) + " | بيدك " + tracker.count(Tracker.MINE));
        if (!changed) return;
        for (int s = 0; s < 4; s++) {
            SpannableStringBuilder sb = new SpannableStringBuilder();
            int sc = s == 1 || s == 2 ? Color.parseColor("#EF5350") : Color.WHITE;
            append(sb, Detector.SUITS[s] + " ", sc, true, false);
            int out = 0;
            for (int r : ORDER) {
                int st = tracker.state(s * 13 + r);
                if (st == Tracker.OUT) out++;
                String t = Detector.RANKS[r];
                if (st == Tracker.OUT) append(sb, t, C_OUT, true, false);
                else if (st == Tracker.MINE) append(sb, t, C_MINE, true, false);
                else append(sb, t, C_PLAYED, false, true);
                sb.append(r == 9 ? " " : "  ");
            }
            append(sb, "(" + out + ")", Color.parseColor("#FFCA28"), true, false);
            rows[s].setText(sb);
        }
    }

    private static void append(SpannableStringBuilder sb, String t, int color, boolean bold, boolean strike) {
        int a = sb.length();
        sb.append(t);
        sb.setSpan(new ForegroundColorSpan(color), a, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        if (bold) sb.setSpan(new StyleSpan(Typeface.BOLD), a, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        if (strike) sb.setSpan(new StrikethroughSpan(), a, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
    }

    private TextView label(String s, int sp, int color) {
        TextView t = new TextView(ctx);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setSingleLine(true);
        return t;
    }

    private TextView btn(String s, View.OnClickListener l) {
        TextView t = label(s, 16, Color.WHITE);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(dp(9), dp(2), dp(9), dp(2));
        t.setOnClickListener(l);
        return t;
    }

    private int dp(int v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }
}

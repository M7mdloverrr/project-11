package io.github.m7mdloverrr.cardtracker;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Floating, draggable panel showing the cards played so far, by suit. */
final class Overlay {
    private static final int[] ORDER = {0, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1}; // A K Q J 10 ... 2
    private static final int RED = Color.parseColor("#EF5350"), COUNT = Color.parseColor("#FFCA28");

    private final Context ctx;
    private final Tracker tracker;
    private final SharedPreferences prefs;
    private final WindowManager wm;
    private final WindowManager.LayoutParams lp;
    private final LinearLayout root, table, easy;
    private final TextView[][] cells = new TextView[4][13];
    private final TextView[] counts = new TextView[4], easyCounts = new TextView[4];
    private final TextView status, modeBtn, collapseBtn;
    private boolean shown, collapsed, easyMode;
    private final int[] loc = new int[2];

    @SuppressLint("ClickableViewAccessibility")
    Overlay(Context ctx, Tracker tracker, Runnable onClose) {
        this.ctx = ctx;
        this.tracker = tracker;
        prefs = ctx.getSharedPreferences("overlay", Context.MODE_PRIVATE);
        easyMode = prefs.getBoolean("easy", false);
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
        status = label("✥", 12, Color.parseColor("#B0BEC5"));
        status.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        header.addView(status);
        modeBtn = btn("", v -> setEasy(!easyMode));
        modeBtn.setTextSize(12);
        header.addView(modeBtn);
        header.addView(btn("↺", v -> { tracker.reset(); refresh(false, true); }));
        collapseBtn = btn("–", v -> setCollapsed(!collapsed));
        header.addView(collapseBtn);
        header.addView(btn("✕", v -> onClose.run()));
        root.addView(header);

        table = new LinearLayout(ctx);
        table.setOrientation(LinearLayout.VERTICAL);
        for (int s = 0; s < 4; s++) {
            LinearLayout row = new LinearLayout(ctx);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            TextView suit = label(Detector.SUITS[s], 15, suitColor(s));
            suit.setGravity(Gravity.CENTER);
            row.addView(suit, new LinearLayout.LayoutParams(dp(16), -2));
            counts[s] = label("0", 11, COUNT);
            counts[s].setTypeface(Typeface.DEFAULT_BOLD);
            counts[s].setGravity(Gravity.CENTER);
            GradientDrawable circle = new GradientDrawable();
            circle.setShape(GradientDrawable.OVAL);
            circle.setColor(Color.argb(60, 255, 202, 40));
            circle.setStroke(dp(1), COUNT);
            counts[s].setBackground(circle);
            LinearLayout.LayoutParams cnt = new LinearLayout.LayoutParams(dp(20), dp(20));
            cnt.setMargins(dp(2), 0, dp(4), 0);
            row.addView(counts[s], cnt);
            for (int i = 0; i < 13; i++) {
                TextView c = label("", 12, suitColor(s));
                c.setTypeface(Typeface.DEFAULT_BOLD);
                c.setGravity(Gravity.CENTER);
                GradientDrawable cb = new GradientDrawable();
                cb.setColor(Color.argb(40, 255, 255, 255));
                cb.setCornerRadius(dp(3));
                c.setBackground(cb);
                LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(dp(19), dp(20));
                clp.setMargins(dp(1), dp(1), dp(1), dp(1));
                row.addView(c, clp);
                cells[s][i] = c;
            }
            table.addView(row);
        }
        root.addView(table);

        easy = new LinearLayout(ctx);
        easy.setOrientation(LinearLayout.HORIZONTAL);
        easy.setGravity(Gravity.CENTER_VERTICAL);
        for (int s = 0; s < 4; s++) {
            TextView suit = label(Detector.SUITS[s], 18, suitColor(s));
            suit.setPadding(dp(s == 0 ? 2 : 10), 0, dp(3), 0);
            easy.addView(suit);
            easyCounts[s] = label("0", 18, COUNT);
            easyCounts[s].setTypeface(Typeface.DEFAULT_BOLD);
            easy.addView(easyCounts[s]);
        }
        root.addView(easy);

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
        table.setOnTouchListener(drag);
        easy.setOnTouchListener(drag);
        applyVisibility();
        refresh(false, true);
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
        collapseBtn.setText(c ? "+" : "–");
        applyVisibility();
    }

    private void setEasy(boolean e) {
        easyMode = e;
        prefs.edit().putBoolean("easy", e).apply();
        applyVisibility();
    }

    private void applyVisibility() {
        table.setVisibility(!collapsed && !easyMode ? View.VISIBLE : View.GONE);
        easy.setVisibility(!collapsed && easyMode ? View.VISIBLE : View.GONE);
        modeBtn.setText(easyMode ? "جدول" : "سهل");
    }

    void refresh(boolean dark, boolean changed) {
        status.setText(dark ? "✥ الشاشة سوداء؟" : "✥ نزل " + tracker.count(Tracker.PLAYED));
        if (!changed) return;
        for (int s = 0; s < 4; s++) {
            int n = 0;
            for (int i = 0; i < 13; i++) {
                int r = ORDER[i];
                boolean played = tracker.state(s * 13 + r) == Tracker.PLAYED;
                if (played) n++;
                cells[s][i].setText(played ? Detector.RANKS[r] : "");
            }
            counts[s].setText(String.valueOf(n));
            easyCounts[s].setText(String.valueOf(n));
        }
    }

    private static int suitColor(int s) {
        return s == 1 || s == 2 ? RED : Color.WHITE;
    }

    private TextView label(String s, int sp, int color) {
        TextView t = new TextView(ctx);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setSingleLine(true);
        t.setIncludeFontPadding(false);
        return t;
    }

    private TextView btn(String s, View.OnClickListener l) {
        TextView t = label(s, 16, Color.WHITE);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(dp(8), dp(4), dp(8), dp(4));
        t.setOnClickListener(l);
        return t;
    }

    private int dp(int v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }
}

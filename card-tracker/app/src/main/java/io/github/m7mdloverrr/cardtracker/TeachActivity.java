package io.github.m7mdloverrr.cardtracker;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.List;

/** Shows cards the reader could not read; the user picks rank and suit and the reader learns them. */
public class TeachActivity extends Activity {
    private static final int[] ORDER = {0, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1};
    private static final int RED = Color.parseColor("#E53935");

    private Unknowns store;
    private List<Unknowns.Item> items;
    private int index, rank = -1, suit = -1;
    private TextView progress, empty;
    private ImageView picture;
    private View controls;
    private Button save;
    private final Button[] rankBtns = new Button[13], suitBtns = new Button[4];

    @Override
    protected void onResume() {
        super.onResume();
        CaptureService.ownScreen = true;
    }

    @Override
    protected void onPause() {
        super.onPause();
        CaptureService.ownScreen = false;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        store = MainActivity.unknowns(this);
        items = store.pending();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setPadding(dp(16), dp(28), dp(16), dp(16));

        TextView title = text("علّمني الورق اللي ما عرفته", 22, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        root.addView(title);
        root.addView(text("شوف الصورة، اختار الرقم والنوع واضغط «حفظ». إذا الصورة مش ورقة اضغط «مش ورقة».", 14, Color.parseColor("#CFD8DC")));
        progress = text("", 14, Color.parseColor("#FFCA28"));
        root.addView(progress);
        empty = text("ما في ورق مجهول هلق. العب شوي وارجع لهون.", 16, Color.parseColor("#CFD8DC"));
        root.addView(empty);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        controls = box;
        root.addView(box);

        picture = new ImageView(this);
        picture.setScaleType(ImageView.ScaleType.FIT_CENTER);
        picture.setBackgroundColor(Color.parseColor("#263238"));
        box.addView(picture, new LinearLayout.LayoutParams(-1, dp(200)));

        box.addView(text("الرقم:", 15, Color.WHITE));
        for (int row = 0; row < 2; row++) {
            LinearLayout r = new LinearLayout(this);
            r.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
            for (int i = row * 7; i < Math.min(13, row * 7 + 7); i++) {
                final int rk = ORDER[i];
                Button btn = small(Detector.RANKS[rk], Color.WHITE, v -> { rank = rk; mark(); });
                rankBtns[rk] = btn;
                r.addView(btn, new LinearLayout.LayoutParams(0, dp(48), 1));
            }
            if (row == 1) r.addView(new View(this), new LinearLayout.LayoutParams(0, dp(48), 1));
            box.addView(r);
        }

        box.addView(text("النوع:", 15, Color.WHITE));
        LinearLayout sr = new LinearLayout(this);
        sr.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        for (int s = 0; s < 4; s++) {
            final int st = s;
            Button btn = small(Detector.SUITS[s] + "\uFE0E", s == 1 || s == 2 ? RED : Color.WHITE, v -> { suit = st; mark(); });
            btn.setTextSize(24);
            suitBtns[s] = btn;
            sr.addView(btn, new LinearLayout.LayoutParams(0, dp(56), 1));
        }
        box.addView(sr);

        save = big("حفظ", v -> teach());
        box.addView(save);
        LinearLayout other = new LinearLayout(this);
        Button notCard = big("مش ورقة", v -> { store.notACard(items.get(index)); items.remove(index); show(); });
        Button skip = big("تخطّي", v -> { index++; show(); });
        other.addView(notCard, new LinearLayout.LayoutParams(0, -2, 1));
        other.addView(skip, new LinearLayout.LayoutParams(0, -2, 1));
        box.addView(other);

        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(Color.parseColor("#101418"));
        sv.addView(root);
        setContentView(sv);
        show();
    }

    private void teach() {
        Unknowns.Item it = items.get(index);
        Learner l = MainActivity.learner(this);
        l.teach(it.rankGrid, it.aspect, (suit == 1 || suit == 2) == it.red ? it.suitGrid : null, rank, suit);
        l.save();
        store.taught(it);
        items.remove(index);
        Toast.makeText(this, "تمام، تعلّم " + Detector.RANKS[rank] + Detector.SUITS[suit], Toast.LENGTH_SHORT).show();
        show();
    }

    private void show() {
        if (index >= items.size()) index = 0;
        boolean any = !items.isEmpty();
        empty.setVisibility(any ? View.GONE : View.VISIBLE);
        controls.setVisibility(any ? View.VISIBLE : View.GONE);
        progress.setText(any ? (index + 1) + " من " + items.size() : "");
        rank = -1;
        suit = -1;
        if (any) {
            Unknowns.Item it = items.get(index);
            Bitmap bmp = BitmapFactory.decodeFile(store.png(it.id).getPath());
            BitmapDrawable d = new BitmapDrawable(getResources(), bmp);
            d.setFilterBitmap(false);
            picture.setImageDrawable(d);
        }
        mark();
    }

    private void mark() {
        for (int r = 0; r < 13; r++) rankBtns[r].setBackground(bg(r == rank));
        for (int s = 0; s < 4; s++) suitBtns[s].setBackground(bg(s == suit));
        save.setEnabled(rank >= 0 && suit >= 0);
    }

    private GradientDrawable bg(boolean on) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(on ? Color.parseColor("#2E7D32") : Color.parseColor("#37474F"));
        g.setStroke(dp(1), Color.parseColor("#101418"));
        g.setCornerRadius(dp(6));
        return g;
    }

    private Button small(String s, int color, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setTextSize(17);
        b.setTextColor(color);
        b.setAllCaps(false);
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setOnClickListener(l);
        return b;
    }

    private Button big(String s, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setTextSize(17);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        return b;
    }

    private TextView text(String s, int sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}

package io.github.m7mdloverrr.cardtracker;

import java.util.ArrayList;
import java.util.List;

/** Finds playing-card corners (rank glyph with a small suit glyph below it) in an ARGB frame. */
public final class Detector {
    public static final String[] RANKS = {"A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"};
    public static final String[] SUITS = {"♠", "♥", "♦", "♣"};
    public static final int RW = 20, RH = 28, SW = 16, SH = 16;

    static final byte OTHER = 0, WHITE = 1, RED = 2, BLACK = 3;

    public static final class Card {
        public final int rank, suit, x, y, h;
        public final double rankDist, suitDist;
        public final boolean[] rankGrid, suitGrid;
        public final double aspect;
        /** Built-in template distance and gap to the best other label, used to decide what to learn. */
        public double builtinRankDist = 1, rankMargin, builtinSuitDist = 1, suitMargin;

        Card(int rank, int suit, int x, int y, int h, double rd, double sd, boolean[] rg, boolean[] sg, double aspect) {
            this.rank = rank; this.suit = suit; this.x = x; this.y = y; this.h = h;
            this.rankDist = rd; this.suitDist = sd; this.rankGrid = rg; this.suitGrid = sg; this.aspect = aspect;
        }

        public int id() { return suit * 13 + rank; }

        @Override public String toString() {
            return (rank >= 0 ? RANKS[rank] : "?") + (suit >= 0 ? SUITS[suit] : "?") + "@" + x + "," + y;
        }
    }

    static final class Comp {
        byte color; int x0, y0, x1, y1, n; boolean used;
        int w() { return x1 - x0 + 1; }
        int h() { return y1 - y0 + 1; }
        float cx() { return (x0 + x1) / 2f; }
    }

    public long[][] rankT = Templates.RANK, suitT = Templates.SUIT;
    public double[] rankA = Templates.RANK_ASPECT;
    public int[] rankL = Templates.RANK_LABEL, suitL = Templates.SUIT_LABEL;
    /** Device-learned templates; only used when the built-in read is unsure. May be null. */
    public Learner learner;
    static final double SURE = 0.12;
    /** A glyph pair in the last frame that looked like a card corner but matched no template well enough. */
    public static final class Unknown {
        public final boolean[] rankGrid, suitGrid; public final double aspect; public final boolean red;
        public final int x0, y0, x1, y1;
        Unknown(boolean[] rg, boolean[] sg, double a, boolean red, int x0, int y0, int x1, int y1) {
            rankGrid = rg; suitGrid = sg; aspect = a; this.red = red; this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1;
        }
    }

    public final List<Unknown> unknowns = new ArrayList<>();

    private byte[] cls = new byte[0];
    private int[] label = new int[0];
    private int[] stack = new int[0];

    /** maskRect (x0,y0,x1,y1) in frame pixels is ignored; may be null. */
    public List<Card> detect(int[] px, int w, int h, int[] maskRect) {
        int n = w * h;
        if (cls.length < n) { cls = new byte[n]; label = new int[n]; stack = new int[n]; }
        for (int i = 0; i < n; i++) {
            int c = px[i];
            int r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
            int mx = Math.max(r, Math.max(g, b)), mn = Math.min(r, Math.min(g, b));
            byte k;
            if (mn >= 125 && mx - mn <= 30) k = WHITE;
            else if (r >= 80 && r - g >= 45 && r - b >= 40 && g < 130) k = RED;
            else if (mx <= 100 && mx - mn <= 50) k = BLACK;
            else k = OTHER;
            cls[i] = k;
            label[i] = 0;
        }
        if (maskRect != null) {
            for (int y = Math.max(0, maskRect[1]); y <= Math.min(h - 1, maskRect[3]); y++)
                for (int x = Math.max(0, maskRect[0]); x <= Math.min(w - 1, maskRect[2]); x++) cls[y * w + x] = OTHER;
        }

        float minH = 0.010f * w, maxH = 0.10f * w, maxW = 0.10f * w;
        int ring = Math.max(2, Math.round(w / 360f));
        List<Comp> comps = new ArrayList<>();
        List<Integer> compIds = new ArrayList<>();
        int next = 0;
        for (int i = 0; i < n; i++) {
            byte k = cls[i];
            if ((k != RED && k != BLACK) || label[i] != 0) continue;
            next++;
            Comp cp = new Comp();
            cp.color = k; cp.x0 = w; cp.y0 = h; cp.x1 = -1; cp.y1 = -1;
            int sp = 0;
            stack[sp++] = i; label[i] = next;
            while (sp > 0) {
                int p = stack[--sp];
                int x = p % w, y = p / w;
                cp.n++;
                if (x < cp.x0) cp.x0 = x; if (x > cp.x1) cp.x1 = x;
                if (y < cp.y0) cp.y0 = y; if (y > cp.y1) cp.y1 = y;
                for (int dy = -1; dy <= 1; dy++) {
                    int yy = y + dy;
                    if (yy < 0 || yy >= h) continue;
                    for (int dx = -1; dx <= 1; dx++) {
                        int xx = x + dx;
                        if (xx < 0 || xx >= w) continue;
                        int q = yy * w + xx;
                        if (label[q] == 0 && cls[q] == k) { label[q] = next; stack[sp++] = q; }
                    }
                }
            }
            if (cp.h() < minH || cp.h() > maxH || cp.w() > maxW || cp.n < 12) continue;
            if (whiteRing(cp, w, h, ring) < 0.45) continue;
            comps.add(cp);
            compIds.add(next);
        }

        List<Card> out = new ArrayList<>();
        unknowns.clear();
        // Each suit candidate S looks for rank glyph(s) R directly above it.
        int m = comps.size();
        Integer[] order = new Integer[m];
        for (int i = 0; i < m; i++) order[i] = i;
        for (int si = 0; si < m; si++) {
            Comp s = comps.get(si);
            if (s.used) continue;
            int best = -1; double bestScore = 1e9;
            for (int ri = 0; ri < m; ri++) {
                if (ri == si) continue;
                Comp r = comps.get(ri);
                if (r.used || r.color != s.color) continue;
                if (!rankAbove(r, s)) continue;
                double score = Math.abs(r.cx() - s.cx()) + Math.abs(s.y0 - r.y1);
                if (score < bestScore) { bestScore = score; best = ri; }
            }
            if (best < 0) continue;
            Comp r = comps.get(best);
            List<Integer> group = new ArrayList<>();
            group.add(best);
            int gx0 = r.x0, gy0 = r.y0, gx1 = r.x1, gy1 = r.y1;
            for (int ri = 0; ri < m; ri++) {
                if (ri == best || ri == si) continue;
                Comp o = comps.get(ri);
                if (o.used || o.color != r.color) continue;
                if (Math.abs(o.y0 - r.y0) > 0.18 * r.h() || Math.abs(o.y1 - r.y1) > 0.18 * r.h()) continue;
                int gap = o.x0 > gx1 ? o.x0 - gx1 : gx0 - o.x1;
                if (gap > 0.35 * r.h()) continue;
                if (!rankAbove(o, s) && !(o.cx() > s.x0 - 1.4 * s.w() && o.cx() < s.x1 + 1.4 * s.w())) continue;
                // Only "10" has two glyphs; its "1" is narrow. Stops neighbouring cards' ranks merging.
                if (group.size() > 1) continue;
                Comp left = o.x0 < r.x0 ? o : r, right = left == o ? r : o;
                if (left.w() > 0.5 * left.h() || right.w() < 0.5 * right.h()) continue;
                group.add(ri);
                gx0 = Math.min(gx0, o.x0); gx1 = Math.max(gx1, o.x1);
                gy0 = Math.min(gy0, o.y0); gy1 = Math.max(gy1, o.y1);
            }
            int[] ids = new int[group.size()];
            for (int g = 0; g < ids.length; g++) ids[g] = compIds.get(group.get(g));
            boolean[] rg = grid(ids, gx0, gy0, gx1, gy1, w, RW, RH);
            boolean[] sg = grid(new int[]{compIds.get(si)}, s.x0, s.y0, s.x1, s.y1, w, SW, SH);
            double aspect = (gx1 - gx0 + 1) / (double) (gy1 - gy0 + 1);
            int rank = -1, suit = -1; double rd = 1, sd = 1, rd2 = 1, sd2 = 1;
            for (int t = 0; t < rankT.length; t++) {
                double d = dist(rg, rankT[t]) + 0.35 * Math.abs(Math.log(aspect / rankA[t]));
                if (d < rd) { if (rankL[t] != rank) rd2 = rd; rd = d; rank = rankL[t]; }
                else if (rankL[t] != rank && d < rd2) rd2 = d;
            }
            boolean red = s.color == RED;
            for (int t = 0; t < suitT.length; t++) {
                int lab = suitL[t];
                if ((lab == 1 || lab == 2) != red) continue;
                double d = dist(sg, suitT[t]);
                if (d < sd) { if (lab != suit) sd2 = sd; sd = d; suit = lab; }
                else if (lab != suit && d < sd2) sd2 = d;
            }
            double brd = rd, bsd = sd;
            if (learner != null) {
                double[] lr = learner.match(rg, aspect, true, red), ls = learner.match(sg, 1, false, red);
                if (rd > SURE && lr[0] < rd) { rd = lr[0]; rank = (int) lr[1]; }
                if (sd > SURE && ls[0] < sd) { sd = ls[0]; suit = (int) ls[1]; }
            }
            if ((rankT.length > 0 && rd > 0.22) || (suitT.length > 0 && sd > 0.25)) {
                if (rd <= 0.40 && sd <= 0.40)
                    unknowns.add(new Unknown(rg, sg, aspect, red, Math.min(gx0, s.x0), gy0, Math.max(gx1, s.x1), s.y1));
                continue;
            }
            s.used = true;
            for (int g : group) comps.get(g).used = true;
            Card card = new Card(rank, suit, (gx0 + gx1) / 2, (gy0 + gy1) / 2, gy1 - gy0 + 1, rd, sd, rg, sg, aspect);
            card.builtinRankDist = brd; card.rankMargin = rd2 - brd;
            card.builtinSuitDist = bsd; card.suitMargin = sd2 - bsd;
            out.add(card);
        }
        return out;
    }

    private static boolean rankAbove(Comp r, Comp s) {
        double gap = s.y0 - r.y1;
        if (gap < -0.06 * r.h() || gap > 0.55 * r.h()) return false;
        double ratio = r.h() / (double) s.h();
        if (ratio < 0.85 || ratio > 2.6) return false;
        return r.cx() > s.x0 - 1.0 * s.w() && r.cx() < s.x1 + 1.0 * s.w();
    }

    private double whiteRing(Comp c, int w, int h, int d) {
        int x0 = c.x0 - d, y0 = c.y0 - d, x1 = c.x1 + d, y1 = c.y1 + d;
        int tot = 0, white = 0;
        for (int x = x0; x <= x1; x++) {
            for (int y : new int[]{y0, y1}) {
                tot++;
                if (x >= 0 && x < w && y >= 0 && y < h && cls[y * w + x] == WHITE) white++;
            }
        }
        for (int y = y0 + 1; y < y1; y++) {
            for (int x : new int[]{x0, x1}) {
                tot++;
                if (x >= 0 && x < w && y >= 0 && y < h && cls[y * w + x] == WHITE) white++;
            }
        }
        return tot == 0 ? 0 : white / (double) tot;
    }

    private boolean[] grid(int[] ids, int x0, int y0, int x1, int y1, int w, int gw, int gh) {
        boolean[] g = new boolean[gw * gh];
        int bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        for (int gy = 0; gy < gh; gy++) {
            int sy0 = y0 + gy * bh / gh, sy1 = Math.max(sy0 + 1, y0 + (gy + 1) * bh / gh);
            for (int gx = 0; gx < gw; gx++) {
                int sx0 = x0 + gx * bw / gw, sx1 = Math.max(sx0 + 1, x0 + (gx + 1) * bw / gw);
                int on = 0, tot = 0;
                for (int y = sy0; y < sy1; y++)
                    for (int x = sx0; x < sx1; x++) {
                        tot++;
                        int l = label[y * w + x];
                        for (int id : ids) if (l == id) { on++; break; }
                    }
                g[gy * gw + gx] = on * 2 >= tot;
            }
        }
        return g;
    }

    static double dist(boolean[] a, long[] t) {
        int diff = 0;
        for (int i = 0; i < a.length; i++) {
            boolean b = ((t[i >> 6] >>> (i & 63)) & 1L) != 0;
            if (a[i] != b) diff++;
        }
        return diff / (double) a.length;
    }

    public static long[] pack(boolean[] g) {
        long[] t = new long[(g.length + 63) / 64];
        for (int i = 0; i < g.length; i++) if (g[i]) t[i >> 6] |= 1L << (i & 63);
        return t;
    }
}

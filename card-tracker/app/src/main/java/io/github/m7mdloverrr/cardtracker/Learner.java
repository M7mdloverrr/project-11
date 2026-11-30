package io.github.m7mdloverrr.cardtracker;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Learns extra rank/suit templates from this device's screen. A glyph is only learned when the
 * built-in templates read it with a clear margin, it adds something new, and it was seen in
 * several frames; learned templates are only consulted when the built-in read is not sure.
 * Cards the user labels on the teach screen are trusted straight away and never evicted.
 */
public final class Learner {
    static final double LEARN_MAX = 0.16, LEARN_MARGIN = 0.08, NOVEL = 0.04, CLASH = 0.06;
    static final int HITS = 3, MAX_PER_LABEL = 24;
    private static final int VERSION = 2;
    private static Learner shared;
    private static File sharedFile;

    static final class Sample {
        final long[] grid; final double aspect; final int label; final boolean taught; int hits; long seq;
        Sample(long[] g, double a, int l, int h, long s, boolean t) { grid = g; aspect = a; label = l; hits = h; seq = s; taught = t; }
    }

    final List<Sample> ranks = new ArrayList<>(), suits = new ArrayList<>();
    private long seq;
    private boolean dirty;

    /** One learner per process, shared by the capture service and the teach screen. */
    public static synchronized Learner get(File f) {
        if (shared == null) { shared = load(f); sharedFile = f; }
        return shared;
    }

    public synchronized void save() { if (sharedFile != null) save(sharedFile); }

    public synchronized boolean dirty() { return dirty; }

    public synchronized int learned() {
        int n = 0;
        for (Sample s : ranks) if (s.hits >= HITS) n++;
        for (Sample s : suits) if (s.hits >= HITS) n++;
        return n;
    }

    public synchronized int taught() {
        int n = 0;
        for (Sample s : ranks) if (s.taught) n++;
        return n;
    }

    public synchronized void clear() { ranks.clear(); suits.clear(); dirty = true; }

    /** The user says this unread card is rank/suit; suitGrid is null when it came from a glyph of the other colour. */
    public synchronized void teach(long[] rankGrid, double aspect, long[] suitGrid, int rank, int suit) {
        put(ranks, rankGrid, aspect, rank, true);
        if (suitGrid != null) put(suits, suitGrid, 1, suit, false);
        dirty = true;
    }

    private void put(List<Sample> pool, long[] g, double aspect, int label, boolean rank) {
        for (int i = pool.size() - 1; i >= 0; i--) {
            Sample s = pool.get(i);
            if (s.label != label && !s.taught && d(g, s, aspect, rank) < CLASH) pool.remove(i);
        }
        pool.add(new Sample(g, aspect, label, HITS, ++seq, true));
    }

    private static double d(long[] g, Sample s, double aspect, boolean rank) {
        return dist(g, s.grid, rank ? Detector.RW * Detector.RH : Detector.SW * Detector.SH)
                + (rank ? 0.35 * Math.abs(Math.log(aspect / s.aspect)) : 0);
    }

    /** Feeds a detected card; learns its glyphs if the built-in read was confident. */
    public synchronized void observe(Detector.Card c) {
        if (c.rank < 0 || c.suit < 0) return;
        if (c.builtinRankDist <= LEARN_MAX && c.rankMargin >= LEARN_MARGIN && c.builtinRankDist > NOVEL)
            add(ranks, Detector.pack(c.rankGrid), c.aspect, c.rank, true);
        if (c.builtinSuitDist <= LEARN_MAX && c.suitMargin >= LEARN_MARGIN && c.builtinSuitDist > NOVEL)
            add(suits, Detector.pack(c.suitGrid), 1, c.suit, false);
    }

    private void add(List<Sample> pool, long[] g, double aspect, int label, boolean rank) {
        Sample near = null; double nd = 1;
        for (int i = pool.size() - 1; i >= 0; i--) {
            Sample s = pool.get(i);
            double d = d(g, s, aspect, rank);
            if (s.label != label && d < CLASH) {
                if (!s.taught) { pool.remove(i); dirty = true; }
                return;
            }
            if (s.label == label && d < nd) { nd = d; near = s; }
        }
        if (near != null && nd < NOVEL) {
            if (near.hits < HITS && ++near.hits == HITS) dirty = true;
            near.seq = ++seq;
            return;
        }
        int same = 0; Sample oldest = null;
        for (Sample s : pool) if (s.label == label && !s.taught) { same++; if (oldest == null || s.seq < oldest.seq) oldest = s; }
        if (same >= MAX_PER_LABEL) pool.remove(oldest);
        pool.add(new Sample(g, aspect, label, 1, ++seq, false));
    }

    /** Best learned match as {dist, label}; label -1 if none. */
    synchronized double[] match(boolean[] g, double aspect, boolean rank, boolean red) {
        double best = 1; int lab = -1;
        for (Sample s : rank ? ranks : suits) {
            if (s.hits < HITS) continue;
            if (!rank && red != (s.label == 1 || s.label == 2)) continue;
            double d = Detector.dist(g, s.grid) + (rank ? 0.35 * Math.abs(Math.log(aspect / s.aspect)) : 0);
            if (d < best) { best = d; lab = s.label; }
        }
        return new double[]{best, lab};
    }

    private static double dist(long[] a, long[] b, int bits) {
        int diff = 0;
        for (int i = 0; i < a.length; i++) diff += Long.bitCount(a[i] ^ b[i]);
        return diff / (double) bits;
    }

    public synchronized void save(File f) {
        File tmp = new File(f.getPath() + ".tmp");
        try (DataOutputStream o = new DataOutputStream(new FileOutputStream(tmp))) {
            o.writeInt(VERSION);
            for (List<Sample> pool : Arrays.asList(ranks, suits)) {
                o.writeInt(pool.size());
                for (Sample s : pool) {
                    o.writeInt(s.label); o.writeInt(s.hits); o.writeDouble(s.aspect); o.writeBoolean(s.taught); o.writeInt(s.grid.length);
                    for (long v : s.grid) o.writeLong(v);
                }
            }
        } catch (Exception e) {
            return;
        }
        if (tmp.renameTo(f)) dirty = false;
    }

    public static Learner load(File f) {
        Learner l = new Learner();
        if (!f.exists()) return l;
        try (DataInputStream in = new DataInputStream(new FileInputStream(f))) {
            int version = in.readInt();
            if (version != 1 && version != VERSION) return l;
            for (List<Sample> pool : Arrays.asList(l.ranks, l.suits)) {
                int n = in.readInt();
                for (int i = 0; i < n; i++) {
                    int lab = in.readInt(), hits = in.readInt(); double a = in.readDouble();
                    boolean taught = version >= 2 && in.readBoolean();
                    long[] g = new long[in.readInt()];
                    for (int k = 0; k < g.length; k++) g[k] = in.readLong();
                    pool.add(new Sample(g, a, lab, hits, ++l.seq, taught));
                }
            }
        } catch (Exception e) {
            return new Learner();
        }
        return l;
    }
}

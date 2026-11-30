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
 * Cards the reader could not read, kept so the user can label them on the teach screen.
 * Each one is {id}.bin (glyph grids) plus {id}.png (picture); "not a card" leaves only {id}.ign
 * so the same shape is not asked about again.
 */
public final class Unknowns {
    static final int MAX = 60;
    static final double SAME_RANK = 0.08, SAME_SUIT = 0.10;

    public static final class Item {
        public final String id; public final long[] rankGrid, suitGrid; public final double aspect; public final boolean red;
        Item(String id, long[] rg, long[] sg, double a, boolean red) { this.id = id; rankGrid = rg; suitGrid = sg; aspect = a; this.red = red; }
    }

    private static Unknowns shared;
    private final File dir;
    private final List<Item> pending = new ArrayList<>(), ignored = new ArrayList<>();

    public static synchronized Unknowns get(File dir) {
        if (shared == null) shared = new Unknowns(dir);
        return shared;
    }

    private Unknowns(File dir) {
        this.dir = dir;
        dir.mkdirs();
        String[] names = dir.list();
        if (names == null) return;
        Arrays.sort(names);
        for (String n : names) {
            boolean bin = n.endsWith(".bin"), ign = n.endsWith(".ign");
            if (!bin && !ign) continue;
            Item it = read(new File(dir, n), n.substring(0, n.length() - 4));
            if (it == null) continue;
            if (bin && !png(it.id).exists()) { new File(dir, n).delete(); continue; }
            (bin ? pending : ignored).add(it);
        }
    }

    public File png(String id) { return new File(dir, id + ".png"); }

    public synchronized List<Item> pending() { return new ArrayList<>(pending); }

    public synchronized int count() { return pending.size(); }

    /** Returns a new id when this shape is new and should be saved with a picture, else null. */
    public synchronized String add(Detector.Unknown u) {
        if (pending.size() >= MAX) return null;
        long[] rg = Detector.pack(u.rankGrid), sg = Detector.pack(u.suitGrid);
        for (List<Item> l : Arrays.asList(pending, ignored))
            for (Item it : l) if (it.red == u.red && same(rg, it.rankGrid, sg, it.suitGrid)) return null;
        String id = String.valueOf(System.currentTimeMillis());
        Item it = new Item(id, rg, sg, u.aspect, u.red);
        if (!write(new File(dir, id + ".bin"), it)) return null;
        pending.add(it);
        return id;
    }

    /** The picture could not be written; forget the item. */
    public synchronized void drop(String id) {
        remove(id);
        new File(dir, id + ".bin").delete();
    }

    public synchronized void taught(Item it) {
        remove(it.id);
        new File(dir, it.id + ".bin").delete();
        png(it.id).delete();
    }

    public synchronized void notACard(Item it) {
        remove(it.id);
        if (new File(dir, it.id + ".bin").renameTo(new File(dir, it.id + ".ign"))) ignored.add(it);
        png(it.id).delete();
    }

    private void remove(String id) {
        for (int i = pending.size() - 1; i >= 0; i--) if (pending.get(i).id.equals(id)) pending.remove(i);
    }

    static boolean same(long[] r1, long[] r2, long[] s1, long[] s2) {
        return bits(r1, r2) / (double) (Detector.RW * Detector.RH) < SAME_RANK
                && bits(s1, s2) / (double) (Detector.SW * Detector.SH) < SAME_SUIT;
    }

    private static int bits(long[] a, long[] b) {
        int n = 0;
        for (int i = 0; i < a.length; i++) n += Long.bitCount(a[i] ^ b[i]);
        return n;
    }

    private static boolean write(File f, Item it) {
        try (DataOutputStream o = new DataOutputStream(new FileOutputStream(f))) {
            o.writeDouble(it.aspect); o.writeBoolean(it.red);
            for (long[] g : new long[][]{it.rankGrid, it.suitGrid}) { o.writeInt(g.length); for (long v : g) o.writeLong(v); }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static Item read(File f, String id) {
        try (DataInputStream in = new DataInputStream(new FileInputStream(f))) {
            double a = in.readDouble(); boolean red = in.readBoolean();
            long[][] g = new long[2][];
            for (int k = 0; k < 2; k++) { g[k] = new long[in.readInt()]; for (int i = 0; i < g[k].length; i++) g[k][i] = in.readLong(); }
            return new Item(id, g[0], g[1], a, red);
        } catch (Exception e) {
            return null;
        }
    }
}

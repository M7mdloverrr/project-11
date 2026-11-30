package io.github.m7mdloverrr.cardtracker;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Keeps the per-round state of all 52 cards from successive detections. */
public final class Tracker {
    public static final int OUT = 0, MINE = 1, PLAYED = 2;

    private final boolean[] played = new boolean[52];
    private final boolean[] mine = new boolean[52];
    private static final int CONFIRM = 3;
    private final java.util.ArrayDeque<Set<Integer>> tables = new java.util.ArrayDeque<>(), hands = new java.util.ArrayDeque<>();
    private Set<Integer> prevTable = new HashSet<>();
    private final Set<Integer> stale = new HashSet<>();
    private int lastHandSize = 0;

    public synchronized int state(int id) {
        if (played[id]) return PLAYED;
        if (mine[id]) return MINE;
        return OUT;
    }

    public synchronized int count(int state) {
        int n = 0;
        for (int i = 0; i < 52; i++) if (state(i) == state) n++;
        return n;
    }

    public synchronized void reset() {
        for (int i = 0; i < 52; i++) { played[i] = false; mine[i] = false; }
        stale.clear();
        stale.addAll(prevTable);
        lastHandSize = 99;
    }

    /** Cards in the bottom-most row (lower part of the screen) are the player's hand. */
    public static boolean[] handMask(List<Detector.Card> cards, int frameH) {
        boolean[] hand = new boolean[cards.size()];
        int maxY = -1, glyph = 0;
        for (Detector.Card c : cards) if (c.y > maxY) { maxY = c.y; glyph = c.h; }
        if (maxY < 0.6 * frameH) return hand;
        for (int i = 0; i < cards.size(); i++) hand[i] = Math.abs(cards.get(i).y - maxY) < 0.6 * glyph;
        return hand;
    }

    /**
     * Small cards a player shows beside their avatar (the King of Hearts in King, the Queens in Girls).
     * They are not played yet, so they are ignored. Positions are fractions of a 1080x2340 game screen.
     */
    public static boolean revealed(Detector.Card c, int frameW, int frameH) {
        double x = c.x / (double) frameW, y = c.y / (double) frameH;
        if (y > 0.215 && y < 0.285 && x > 0.24 && x < 0.42) return true;
        return y > 0.50 && y < 0.62 && (x < 0.12 || x > 0.88);
    }

    /**
     * Trix columns hold an unbroken run of one suit, so a card hidden under its neighbours in a
     * column of 3+ visible cards (same suit, same x) is filled in from the highest and lowest ones.
     */
    static Set<Integer> trixColumnGaps(List<Detector.Card> cards, boolean[] handMask, int frameW, int frameH) {
        Set<Integer> out = new HashSet<>();
        int n = cards.size();
        boolean[] done = new boolean[n];
        for (int i = 0; i < n; i++) {
            Detector.Card a = cards.get(i);
            if (done[i] || handMask[i] || a.rank < 0 || a.suit < 0 || a.y < 0.2 * frameH) continue;
            int lo = 99, hi = -1, count = 0;
            for (int j = i; j < n; j++) {
                Detector.Card b = cards.get(j);
                if (handMask[j] || b.rank < 0 || b.suit != a.suit || b.y < 0.2 * frameH) continue;
                if (Math.abs(b.x - a.x) > 0.03 * frameW) continue;
                done[j] = true;
                count++;
                int v = b.rank == 0 ? 13 : b.rank; // ace high
                lo = Math.min(lo, v);
                hi = Math.max(hi, v);
            }
            if (count < 3) continue;
            for (int v = lo; v <= hi; v++) out.add(a.suit * 13 + (v == 13 ? 0 : v));
        }
        return out;
    }

    private static Set<Integer> confirmed(java.util.ArrayDeque<Set<Integer>> q, Set<Integer> now) {
        q.addLast(now);
        while (q.size() > CONFIRM) q.removeFirst();
        Set<Integer> s = new HashSet<>(now);
        if (q.size() < CONFIRM) { s.clear(); return s; }
        for (Set<Integer> o : q) s.retainAll(o);
        return s;
    }

    /** Returns true when the visible state changed. */
    public synchronized boolean update(List<Detector.Card> cards, int frameW, int frameH) {
        boolean[] handMask = handMask(cards, frameH);
        Set<Integer> table = new HashSet<>(), hand = new HashSet<>();
        for (int i = 0; i < cards.size(); i++) {
            Detector.Card c = cards.get(i);
            if (c.rank < 0 || c.suit < 0) continue;
            if (handMask[i]) hand.add(c.id());
            else if (!revealed(c, frameW, frameH)) table.add(c.id());
        }
        table.addAll(trixColumnGaps(cards, handMask, frameW, frameH));
        Set<Integer> confTable = confirmed(tables, table);
        Set<Integer> confHand = confirmed(hands, hand);
        prevTable = table;

        boolean[] before = snapshot();
        boolean newRound = confHand.size() >= lastHandSize + 4;
        for (int id : confHand) if (played[id]) newRound = true;
        if (newRound && !confHand.isEmpty()) {
            stale.clear();
            for (int id : table) if (played[id]) stale.add(id);
            for (int i = 0; i < 52; i++) played[i] = false;
        }
        stale.retainAll(table);
        for (int id : confTable) {
            if (stale.contains(id) || confHand.contains(id)) continue;
            played[id] = true;
        }
        if (!confHand.isEmpty()) {
            for (int i = 0; i < 52; i++) mine[i] = confHand.contains(i);
            lastHandSize = confHand.size();
        } else if (hand.isEmpty() && !cards.isEmpty()) {
            for (int i = 0; i < 52; i++) if (played[i]) mine[i] = false;
            lastHandSize = 0;
        }
        boolean[] after = snapshot();
        for (int i = 0; i < before.length; i++) if (before[i] != after[i]) return true;
        return false;
    }

    private boolean[] snapshot() {
        boolean[] s = new boolean[104];
        System.arraycopy(played, 0, s, 0, 52);
        System.arraycopy(mine, 0, s, 52, 52);
        return s;
    }
}

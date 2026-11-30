package io.github.m7mdloverrr.cardtracker;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Keeps the per-round state of all 52 cards from successive detections. */
public final class Tracker {
    public static final int OUT = 0, MINE = 1, PLAYED = 2;

    private final boolean[] played = new boolean[52];
    private final boolean[] mine = new boolean[52];
    private Set<Integer> prevTable = new HashSet<>(), prevHand = new HashSet<>();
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

    /** Returns true when the visible state changed. */
    public synchronized boolean update(List<Detector.Card> cards, int frameH) {
        boolean[] handMask = handMask(cards, frameH);
        Set<Integer> table = new HashSet<>(), hand = new HashSet<>();
        for (int i = 0; i < cards.size(); i++) {
            Detector.Card c = cards.get(i);
            if (c.rank < 0 || c.suit < 0) continue;
            (handMask[i] ? hand : table).add(c.id());
        }
        Set<Integer> confTable = new HashSet<>(table);
        confTable.retainAll(prevTable);
        Set<Integer> confHand = new HashSet<>(hand);
        confHand.retainAll(prevHand);
        prevTable = table;
        prevHand = hand;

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

import io.github.m7mdloverrr.cardtracker.*;
import javax.imageio.ImageIO;
import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Regression gate: on-device learning must never make the reading worse. Exits 1 if it does. */
public class LearnTest {
    static final int[] WIDTHS = {720, 660, 600, 540, 480};

    public static void main(String[] a) throws Exception {
        int[] base = eval(null, false);
        Learner l = new Learner();
        for (int pass = 0; pass < 2; pass++) eval(l, true);
        int[] after = eval(l, false);
        System.out.printf("built-in only: ok=%d wrong=%d miss=%d extra=%d%n", base[0], base[1], base[2], base[3]);
        System.out.printf("with learning: ok=%d wrong=%d miss=%d extra=%d (learned %d)%n", after[0], after[1], after[2], after[3], l.learned());
        // New-device simulation: each screenshot is read with templates trained without it, learning
        // from some resolutions and tested on the others.
        Train.run("collect", -1);
        int[] nb = new int[4], nl = new int[4], nt = new int[4];
        int taughtN = 0;
        for (int ei = 0; ei < Train.GT.length; ei++) {
            Learner nl0 = new Learner();
            int[] b0 = evalOne(ei, null, new int[]{660, 540, 480}, false);
            evalOne(ei, nl0, new int[]{720, 600, 1080}, true);
            int[] l0 = evalOne(ei, nl0, new int[]{660, 540, 480}, false);
            taughtN += teachOne(ei, nl0, 720);
            int[] t0 = evalOne(ei, nl0, new int[]{660, 540, 480}, false);
            for (int k = 0; k < 4; k++) { nb[k] += b0[k]; nl[k] += l0[k]; nt[k] += t0[k]; }
        }
        System.out.printf("new device, built-in only: ok=%d wrong=%d miss=%d%n", nb[0], nb[1], nb[2]);
        System.out.printf("new device, with learning: ok=%d wrong=%d miss=%d%n", nl[0], nl[1], nl[2]);
        System.out.printf("new device, + user taught %d unread cards: ok=%d wrong=%d miss=%d%n", taughtN, nt[0], nt[1], nt[2]);
        boolean worse = after[0] < base[0] || after[1] > base[1] || after[3] > base[3]
                || nl[0] < nb[0] || nl[1] > nb[1] || nl[3] > nb[3]
                || nt[0] < nl[0] || nt[1] > nl[1] || nt[3] > nl[3];
        System.out.println(worse ? "FAIL: learning made reading worse" : "PASS");
        if (worse) System.exit(1);
    }

    static int[] eval(Learner l, boolean feed) throws Exception {
        int[] t = new int[4];
        for (int ei = 0; ei < Train.GT.length; ei++) {
            int[] r = run(ei, l, WIDTHS, feed, false);
            for (int k = 0; k < 4; k++) t[k] += r[k];
        }
        return t;
    }

    static int[] evalOne(int ei, Learner l, int[] widths, boolean feed) throws Exception {
        return run(ei, l, widths, feed, true);
    }

    /** Returns {ok, wrong, miss, extra}; when feeding, each frame is shown 3 times like live play. */
    static int[] run(int ei, Learner l, int[] widths, boolean feed, boolean holdOut) throws Exception {
        int ok = 0, bad = 0, miss = 0, extra = 0;
        {
            String[] e = Train.GT[ei];
            var src = ImageIO.read(new File("tools/" + e[0]));
            List<String[]> gt = new ArrayList<>();
            if (!e[1].isEmpty()) for (String s : e[1].split("\\|")) gt.add(s.split(" "));
            for (int w : widths) {
                int[] px = Train.pixels(src, w);
                int h = px.length / w;
                Detector det = new Detector();
                if (holdOut) holdOut(det, ei);
                det.learner = l;
                List<Detector.Card> cards = det.detect(px, w, h, null);
                if (feed) {
                    for (int k = 0; k < 3; k++) for (Detector.Card c : det.detect(px, w, h, null)) l.observe(c);
                    continue;
                }
                double f = 724.0 / w;
                boolean[] hit = new boolean[gt.size()];
                for (Detector.Card c : cards) {
                    int best = -1; double bd = 32;
                    for (int i = 0; i < gt.size(); i++) {
                        double d = Math.hypot(c.x * f - Integer.parseInt(gt.get(i)[1]), c.y * f - Integer.parseInt(gt.get(i)[2]));
                        if (d < bd) { bd = d; best = i; }
                    }
                    if (best < 0) { extra++; continue; }
                    hit[best] = true;
                    String got = Detector.RANKS[c.rank] + Detector.SUITS[c.suit];
                    if (got.equals(gt.get(best)[0])) ok++;
                    else { bad++; System.out.println((l == null ? "base " : "learn ") + e[0] + "@" + w + " WRONG " + gt.get(best)[0] + " got " + got); }
                }
                for (boolean b : hit) if (!b) miss++;
            }
        }
        return new int[]{ok, bad, miss, extra};
    }

    static void holdOut(Detector det, int ei) {
        List<long[]> rk = new ArrayList<>(), sk = new ArrayList<>();
        List<Double> ra = new ArrayList<>();
        List<Integer> rl = new ArrayList<>(), sl = new ArrayList<>();
        for (int t = 0; t < Train.RK.size(); t++) if (Train.SRC.get(t) != ei) {
            rk.add(Train.RK.get(t)); ra.add(Train.RA.get(t)); rl.add(Train.RL.get(t)); sk.add(Train.SK.get(t)); sl.add(Train.SL.get(t));
        }
        det.rankT = rk.toArray(new long[0][]); det.suitT = sk.toArray(new long[0][]);
        det.rankA = ra.stream().mapToDouble(x -> x).toArray();
        det.rankL = rl.stream().mapToInt(x -> x).toArray(); det.suitL = sl.stream().mapToInt(x -> x).toArray();
    }

    /** Plays the user on the teach screen: labels each unread card from the ground truth. */
    static int teachOne(int ei, Learner l, int w) throws Exception {
        String[] e = Train.GT[ei];
        if (e[1].isEmpty()) return 0;
        int[] px = Train.pixels(ImageIO.read(new File("tools/" + e[0])), w);
        Detector det = new Detector();
        holdOut(det, ei);
        det.learner = l;
        det.detect(px, w, px.length / w, null);
        double f = 724.0 / w;
        int n = 0;
        for (Detector.Unknown u : det.unknowns) {
            double cx = (u.x0 + u.x1) / 2.0 * f, cy = (u.y0 + 0.35 * (u.y1 - u.y0)) * f;
            String lab = null; double bd = 32;
            for (String g : e[1].split("\\|")) {
                String[] p = g.split(" ");
                double d = Math.hypot(cx - Integer.parseInt(p[1]), cy - Integer.parseInt(p[2]));
                if (d < bd) { bd = d; lab = p[0]; }
            }
            if (lab == null) continue;
            l.teach(Detector.pack(u.rankGrid), u.aspect, Detector.pack(u.suitGrid), Train.rankOf(lab), Train.suitOf(lab));
            n++;
        }
        return n;
    }
}

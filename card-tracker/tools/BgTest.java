import io.github.m7mdloverrr.cardtracker.*;
import javax.imageio.ImageIO;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Repaints everything except the white card faces with other table backgrounds and re-reads. */
public class BgTest {
    static final String[] KINDS = {"original", "black", "navy", "red", "green", "yellow", "light-grey", "white", "noise", "stripes", "gradient"};

    public static void main(String[] a) throws Exception {
        boolean fail = false;
        int[] base = null;
        for (String kind : a.length > 2 ? new String[]{"original", a[0]} : KINDS) {
            int ok = 0, bad = 0, miss = 0, extra = 0;
            for (String[] e : Train.GT) {
                var src = ImageIO.read(new File("tools/" + e[0]));
                List<String[]> gt = new ArrayList<>();
                if (!e[1].isEmpty()) for (String s : e[1].split("\\|")) gt.add(s.split(" "));
                for (int w : new int[]{720, 540}) {
                    int[] px = Train.pixels(src, w);
                    int h = px.length / w;
                    if (!kind.equals("original")) repaint(px, w, h, kind);
                    if (a.length > 0 && kind.equals(a[0]) && w == 720 && e[0].equals("s2.jpg")) save(px, w, h, "/tmp/bg-" + kind + ".png");
                    List<Detector.Card> cards = new Detector().detect(px, w, h, null);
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
                        if ((Detector.RANKS[c.rank] + Detector.SUITS[c.suit]).equals(gt.get(best)[0])) ok++; else bad++;
                    }
                    for (int i = 0; i < hit.length; i++) if (!hit[i]) { miss++; if (a.length > 1 && kind.equals(a[0])) System.out.println("  miss " + e[0] + "@" + w + " " + String.join(" ", gt.get(i))); }
                }
            }
            if (base == null) base = new int[]{ok, bad, miss, extra};
            boolean worse = ok < base[0] - 2 || bad > base[1] || extra > base[3];
            fail |= worse;
            System.out.printf("%-11s ok=%d wrong=%d miss=%d extra=%d%s%n", kind, ok, bad, miss, extra, worse ? "  <-- WORSE" : "");
        }
        System.out.println(fail ? "FAIL" : "PASS");
        if (fail) System.exit(1);
    }

    /** Background = non-white pixels reachable from the screen edge; card faces and the glyphs they enclose stay. */
    static void repaint(int[] px, int w, int h, String kind) {
        boolean[] white = new boolean[w * h];
        for (int i = 0; i < px.length; i++) {
            int c = px[i], r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
            int mx = Math.max(r, Math.max(g, b)), mn = Math.min(r, Math.min(g, b));
            white[i] = mn >= 125 && mx - mn <= 30;
        }
        boolean[] card = new boolean[w * h];
        java.util.Arrays.fill(card, true);
        int[] st = new int[w * h];
        int sp = 0;
        for (int x = 0; x < w; x++) for (int y : new int[]{0, h - 1}) { int i = y * w + x; if (!white[i] && card[i]) { card[i] = false; st[sp++] = i; } }
        for (int y = 0; y < h; y++) for (int x : new int[]{0, w - 1}) { int i = y * w + x; if (!white[i] && card[i]) { card[i] = false; st[sp++] = i; } }
        while (sp > 0) {
            int p = st[--sp], x = p % w, y = p / w;
            int[] nb = {x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1};
            for (int q : nb) if (q >= 0 && card[q] && !white[q]) { card[q] = false; st[sp++] = q; }
        }
        Random rnd = new Random(kind.hashCode());
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                int i = y * w + x;
                if (!card[i]) px[i] = bg(kind, x, y, w, h, rnd);
            }
    }

    static int bg(String k, int x, int y, int w, int h, Random rnd) {
        switch (k) {
            case "black": return rgb(8, 8, 8);
            case "navy": return rgb(15, 25, 70);
            case "red": return rgb(150, 20, 25);
            case "green": return rgb(20, 110, 45);
            case "yellow": return rgb(240, 200, 40);
            case "light-grey": return rgb(205, 205, 205);
            case "white": return rgb(250, 250, 250);
            case "noise": return rgb(rnd.nextInt(256), rnd.nextInt(256), rnd.nextInt(256));
            case "stripes": return ((x + y) / 6) % 2 == 0 ? rgb(20, 20, 20) : rgb(200, 30, 30);
            default: int v = 255 * y / h; return rgb(v, 255 - v, (x * 255) / w);
        }
    }

    static int rgb(int r, int g, int b) { return 0xFF000000 | (r << 16) | (g << 8) | b; }

    static void save(int[] px, int w, int h, String path) throws Exception {
        var img = new java.awt.image.BufferedImage(w, h, java.awt.image.BufferedImage.TYPE_INT_RGB);
        img.setRGB(0, 0, w, h, px, 0, w);
        ImageIO.write(img, "png", new File(path));
    }
}

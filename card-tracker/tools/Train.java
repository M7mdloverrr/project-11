import io.github.m7mdloverrr.cardtracker.Detector;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.awt.*;
import java.io.*;
import java.util.*;
import java.util.List;

public class Train {
    static String[][] GT = {
        {"s1.jpg", "Q♣ 328 520|7♦ 238 640|K♥ 415 642|4♥ 325 765|A♥ 40 1135|2♠ 133 1135|5♠ 222 1135|7♠ 315 1135|9♠ 405 1135|J♠ 497 1135|10♣ 592 1135"},
        {"s2.jpg", "J♠ 326 520|9♠ 238 642|Q♠ 327 765|3♥ 40 1135|4♥ 115 1135|6♥ 192 1135|A♥ 273 1135|K♦ 352 1135|4♣ 430 1135|6♣ 510 1135|7♣ 588 1135|A♠ 647 215|10♠ 604 247|7♠ 688 247|K♠ 647 285"},
        {"s3.jpg", "2♥ 331 458|8♥ 37 1135|7♠ 132 1135|8♠ 222 1135|J♠ 310 1135|Q♠ 408 1135|K♠ 498 1135|J♦ 590 1135|A♠ 647 215|5♠ 604 247|10♠ 688 247|6♠ 647 285"},
        {"s4.jpg", ""},
        {"s5.jpg", "K♠ 327 520|3♦ 238 642|A♠ 647 215|J♠ 604 247|8♠ 688 247|7♠ 647 285|2♠ 40 1135|3♠ 118 1135|4♠ 195 1135|5♠ 273 1135|6♠ 352 1135|6♣ 430 1135|K♣ 508 1135|A♣ 588 1135"},
        {"s7.jpg", "Q♥ 234 386|5♥ 36 1136|6♥ 81 1136|7♥ 128 1136|9♥ 172 1136|A♥ 218 1136|A♠ 264 1136|3♦ 312 1136|7♦ 357 1136|K♦ 403 1136|6♣ 448 1136|10♣ 496 1136|Q♣ 540 1136|K♣ 588 1136"},
        {"s6.jpg", "2♦ 235 385|2♥ 25 870|Q♠ 193 488|J♠ 193 560|10♠ 195 632|9♠ 190 705|8♠ 190 778|7♠ 190 850|A♦ 288 475|K♦ 288 530|Q♦ 288 585|J♦ 288 640|10♦ 290 700|9♦ 288 755|8♦ 288 812|7♦ 288 868|J♥ 385 528|10♥ 390 598|9♥ 385 668|8♥ 385 742|7♥ 385 815|Q♣ 483 475|J♣ 483 540|10♣ 485 605|9♣ 483 672|8♣ 483 738|7♣ 483 805|6♣ 483 868|3♥ 38 1135|5♥ 105 1135|2♠ 175 1135|3♠ 245 1135|4♠ 315 1135|5♠ 383 1135|A♠ 452 1135|3♦ 520 1135|2♣ 590 1135"},
    };

    static int[] pixels(BufferedImage src, int w) {
        int h = src.getHeight() * w / src.getWidth();
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.drawImage(src, 0, 0, w, h, null);
        g.dispose();
        return img.getRGB(0, 0, w, h, null, 0, w);
    }

    static int rankOf(String l) { return Arrays.asList(Detector.RANKS).indexOf(l.substring(0, l.length() - 1)); }
    static int suitOf(String l) { return Arrays.asList(Detector.SUITS).indexOf(l.substring(l.length() - 1)); }

    static List<long[]> RK = new ArrayList<>(), SK = new ArrayList<>();
    static List<Double> RA = new ArrayList<>();
    static List<Integer> RL = new ArrayList<>(), SL = new ArrayList<>(), SRC = new ArrayList<>();

    public static void main(String[] a) throws Exception {
        String mode = a[0];
        if (mode.equals("loo")) { run("collect", -1); run("loo", -1); return; }
        run(mode, -1);
    }

    static void run(String mode, int unused) throws Exception {
        int[] widths = {1080, 720, 540};
        StringBuilder rk = new StringBuilder(), ra = new StringBuilder(), rl = new StringBuilder(), sk = new StringBuilder(), sl = new StringBuilder();
        int ok = 0, bad = 0, miss = 0, extra = 0;
        for (int ei = 0; ei < GT.length; ei++) {
            String[] e = GT[ei];
            BufferedImage src = ImageIO.read(new File("tools/" + e[0]));
            List<String[]> gt = new ArrayList<>();
            if (!e[1].isEmpty()) for (String s : e[1].split("\\|")) gt.add(s.split(" "));
            for (int w : widths) {
                if ((mode.equals("eval") || mode.equals("loo")) && w == 1080) continue;
                int[] px = pixels(src, w);
                int h = px.length / w;
                Detector det = new Detector();
                if (mode.equals("collect") || mode.equals("train")) { det.rankT = new long[0][]; det.suitT = new long[0][]; }
                if (mode.equals("loo")) {
                    List<long[]> rk2 = new ArrayList<>(), sk2 = new ArrayList<>(); List<Double> ra2 = new ArrayList<>(); List<Integer> rl2 = new ArrayList<>(), sl2 = new ArrayList<>();
                    for (int t = 0; t < RK.size(); t++) if (SRC.get(t) != ei) { rk2.add(RK.get(t)); ra2.add(RA.get(t)); rl2.add(RL.get(t)); sk2.add(SK.get(t)); sl2.add(SL.get(t)); }
                    det.rankT = rk2.toArray(new long[0][]); det.suitT = sk2.toArray(new long[0][]);
                    det.rankA = ra2.stream().mapToDouble(x -> x).toArray(); det.rankL = rl2.stream().mapToInt(x -> x).toArray(); det.suitL = sl2.stream().mapToInt(x -> x).toArray();
                }
                List<Detector.Card> cards = det.detect(px, w, h, null);
                double f = 724.0 / w;
                boolean[] hit = new boolean[gt.size()];
                for (Detector.Card c : cards) {
                    int best = -1; double bd = 32;
                    for (int i = 0; i < gt.size(); i++) {
                        double d = Math.hypot(c.x * f - Integer.parseInt(gt.get(i)[1]), c.y * f - Integer.parseInt(gt.get(i)[2]));
                        if (d < bd) { bd = d; best = i; }
                    }
                    if (best < 0) { extra++; System.out.println(e[0] + "@" + w + " EXTRA " + c + " (724: " + (int) (c.x * f) + "," + (int) (c.y * f) + ") rd=" + c.rankDist); continue; }
                    hit[best] = true;
                    String lab = gt.get(best)[0];
                    if (mode.equals("collect")) {
                        RK.add(Detector.pack(c.rankGrid)); RA.add(c.aspect); RL.add(rankOf(lab)); SK.add(Detector.pack(c.suitGrid)); SL.add(suitOf(lab)); SRC.add(ei);
                    } else if (mode.equals("train")) {
                        rk.append("        ").append(arr(Detector.pack(c.rankGrid))).append(",\n");
                        ra.append(String.format(Locale.ROOT, "%.4f, ", c.aspect));
                        rl.append(rankOf(lab)).append(", ");
                        sk.append("        ").append(arr(Detector.pack(c.suitGrid))).append(",\n");
                        sl.append(suitOf(lab)).append(", ");
                    } else {
                        String got = Detector.RANKS[c.rank] + Detector.SUITS[c.suit];
                        if (got.equals(lab)) ok++; else { bad++; System.out.println(e[0] + "@" + w + " WRONG " + lab + " got " + got + " rd=" + c.rankDist + " sd=" + c.suitDist); }
                    }
                }
                for (int i = 0; i < gt.size(); i++) if (!hit[i]) { miss++; System.out.println(e[0] + "@" + w + " MISS " + String.join(" ", gt.get(i))); }
            }
        }
        System.out.println("ok=" + ok + " wrong=" + bad + " miss=" + miss + " extra=" + extra);
        if (mode.equals("train")) {
            try (PrintWriter pw = new PrintWriter("app/src/main/java/io/github/m7mdloverrr/cardtracker/Templates.java", "UTF-8")) {
                pw.println("package io.github.m7mdloverrr.cardtracker;\n\n// Generated by tools/Train.java from real game screenshots.\nfinal class Templates {");
                pw.println("    static final long[][] RANK = {\n" + rk + "    };");
                pw.println("    static final double[] RANK_ASPECT = {" + ra + "};");
                pw.println("    static final int[] RANK_LABEL = {" + rl + "};");
                pw.println("    static final long[][] SUIT = {\n" + sk + "    };");
                pw.println("    static final int[] SUIT_LABEL = {" + sl + "};\n}");
            }
        }
    }

    static String arr(long[] t) {
        StringBuilder b = new StringBuilder("{");
        for (int i = 0; i < t.length; i++) b.append(i > 0 ? ", " : "").append(t[i]).append("L");
        return b.append("}").toString();
    }
}

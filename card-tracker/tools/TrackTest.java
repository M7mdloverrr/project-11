import io.github.m7mdloverrr.cardtracker.*;
import javax.imageio.ImageIO;
import java.io.File;
import java.util.List;

public class TrackTest {
    public static void main(String[] a) throws Exception {
        for (String f : new String[]{"s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"}) {
            int[] px = Train.pixels(ImageIO.read(new File("tools/" + f + ".jpg")), 720);
            int h = px.length / 720;
            Tracker t = new Tracker();
            Detector d = new Detector();
            long t0 = System.nanoTime();
            List<Detector.Card> c = d.detect(px, 720, h, null);
            long ms = (System.nanoTime() - t0) / 1000000;
            for (int k = 0; k < 3; k++) t.update(d.detect(px, 720, h, null), 720, h);
            StringBuilder played = new StringBuilder(), mine = new StringBuilder();
            for (int id = 0; id < 52; id++) {
                String n = Detector.RANKS[id % 13] + Detector.SUITS[id / 13] + " ";
                if (t.state(id) == Tracker.PLAYED) played.append(n);
                if (t.state(id) == Tracker.MINE) mine.append(n);
            }
            System.out.println(f + " (" + ms + "ms, unsure " + d.unknowns.size() + ") PLAYED: " + played + "\n    MINE: " + mine);
        }
    }
}

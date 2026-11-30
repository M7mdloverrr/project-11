import java.awt.image.BufferedImage; import javax.imageio.ImageIO; import java.io.File; import java.util.*;
public class Dbg { public static void main(String[] a) throws Exception { for (String n : a) { BufferedImage s = ImageIO.read(new File("tools/"+n)); int w=720; int[] px=Train.pixels(s,w); int h=px.length/w; double f=724.0/w;
 List<io.github.m7mdloverrr.cardtracker.Detector.Card> cs = new io.github.m7mdloverrr.cardtracker.Detector().detect(px,w,h,null);
 StringBuilder b=new StringBuilder(n+":"); for (var c: cs) b.append(String.format(" %s%s@%d,%d h%d", io.github.m7mdloverrr.cardtracker.Detector.RANKS[c.rank], io.github.m7mdloverrr.cardtracker.Detector.SUITS[c.suit], (int)(c.x*f),(int)(c.y*f),(int)(c.h*f))); System.out.println(b);}}}

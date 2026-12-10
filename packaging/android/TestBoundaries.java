import java.io.*;
import java.lang.reflect.*;
import java.nio.file.*;

// Runs the actual bounded file copier and filename cleaner without starting an Android Activity.
public final class TestBoundaries {
    public static void main(String[] args) throws Exception {
        Class<?> activity = Class.forName("us.gh0sted5456.runic.MainActivity");
        Method copy = activity.getDeclaredMethod("copyPdf", InputStream.class, File.class); copy.setAccessible(true);
        Method name = activity.getDeclaredMethod("cleanName", String.class); name.setAccessible(true);
        if (!"a_b_bad_.pdf".equals(name.invoke(null, "a/b:bad?.pdf"))) throw new AssertionError("unsafe filename");
        Path output = Paths.get(args[0]);
        byte[] expected = "%PDF-1.7".getBytes("US-ASCII");
        copy.invoke(null, new ByteArrayInputStream(expected), output.toFile());
        if (!java.util.Arrays.equals(expected, Files.readAllBytes(output))) throw new AssertionError("copy changed bytes");
        InputStream oversized = new InputStream() {
            long remaining = (64L << 20) + 1;
            public int read() { return remaining-- > 0 ? 0 : -1; }
            public int read(byte[] bytes, int offset, int length) { if (remaining <= 0) return -1; int count = (int)Math.min(length, remaining); remaining -= count; return count; }
        };
        try { copy.invoke(null, oversized, output.toFile()); throw new AssertionError("oversized PDF accepted"); }
        catch (InvocationTargetException error) { if (!(error.getCause() instanceof IOException)) throw error; }
        Files.delete(output);
        System.out.println("Android boundary checks passed: filename, byte-preserving copy, streamed 64 MiB cap.");
    }
}

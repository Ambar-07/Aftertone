package com.megarohas.amtv;

import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Minimal, hardened LAN-only HTTP server for controlling Apple Music TV from any phone browser.
 * Security: private LAN/loopback only, strict Host validation (anti-DNS-rebinding), 128-bit pairing
 * token via X-AMTV-Token with constant-time compare, no CORS, bounded pool/timeouts/sizes, rate limit.
 */
final class RemoteServer {
    interface Handler {
        String handleState();
        String handleAction(JSONObject body);
    }

    static final int DEFAULT_PORT = 8765;
    private static final String CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final int CODE_LEN = 8;
    private static final int MAX_HEADER_BYTES = 4096;
    private static final int MAX_HEADERS = 32;
    private static final int MAX_BODY_BYTES = 8192;
    private static final int SOCKET_TIMEOUT_MS = 3500;
    private static final int AUTH_FAIL_LIMIT = 10;
    private static final long AUTH_WINDOW_MS = 60_000L;
    private static final byte[] MANIFEST_JSON = ("{\"name\":\"Apple Music TV Remote\",\"short_name\":\"AMTV Remote\","
            + "\"display\":\"standalone\",\"background_color\":\"#0b0b0f\",\"theme_color\":\"#0b0b0f\","
            + "\"icons\":[{\"src\":\"/icon.svg\",\"sizes\":\"any\",\"type\":\"image/svg+xml\"}]}").getBytes(StandardCharsets.UTF_8);
    private static final byte[] ICON_SVG = ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'>"
            + "<rect width='128' height='128' rx='28' fill='#141418'/>"
            + "<rect x='26' y='52' width='12' height='24' rx='6' fill='#fa233b'/>"
            + "<rect x='43' y='38' width='12' height='52' rx='6' fill='#fa233b'/>"
            + "<rect x='60' y='26' width='12' height='76' rx='6' fill='#ff4f64'/>"
            + "<rect x='77' y='40' width='12' height='48' rx='6' fill='#fa233b'/>"
            + "<rect x='94' y='54' width='12' height='20' rx='6' fill='#fa233b'/></svg>").getBytes(StandardCharsets.UTF_8);

    private final byte[] uiHtml;
    private final Handler handler;
    private volatile String token;
    private volatile ServerSocket server;
    private volatile ExecutorService pool;
    private volatile int port;
    private volatile boolean running;

    private final Object authLock = new Object();
    private int authFails;
    private long authWindowStart;

    RemoteServer(String html, String token, Handler handler) {
        this.uiHtml = html.getBytes(StandardCharsets.UTF_8);
        this.token = token;
        this.handler = handler;
    }

    /** 8 unambiguous chars (32^8 = 1.1 trillion combos): fast to type on laptop, persistent until manually reset. */
    static String newToken() {
        SecureRandom rng = new SecureRandom();
        StringBuilder sb = new StringBuilder(CODE_LEN);
        for (int i = 0; i < CODE_LEN; i++) sb.append(CODE_CHARS.charAt(rng.nextInt(CODE_CHARS.length())));
        return sb.toString();
    }

    static boolean isValidTokenFormat(String t) {
        return t != null && t.matches("[2-9A-HJ-NP-Z]{8}");
    }

    static String normalizeToken(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[\\s-]+", "").toUpperCase(Locale.US);
    }

    static String formatCode(String token) {
        String t = normalizeToken(token);
        return t.length() == 8 ? t.substring(0, 4) + "-" + t.substring(4) : t;
    }

    void setToken(String token) {
        this.token = token;
    }

    String getToken() {
        return token;
    }

    boolean isRunning() {
        return running && server != null && !server.isClosed();
    }

    int getPort() {
        return port;
    }

    String getPairUrl() {
        String ip = lanIp();
        if (!isRunning() || ip == null) return "";
        return "http://" + ip + ":" + port + "/#" + token;
    }

    String getDisplayUrl() {
        String ip = lanIp();
        if (!isRunning() || ip == null) return "";
        return "http://" + ip + ":" + port;
    }

    synchronized boolean start() {
        if (isRunning()) return true;
        try {
            ServerSocket ss;
            try {
                ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(DEFAULT_PORT));
            } catch (IOException busy) {
                ss = new ServerSocket(0);
            }
            server = ss;
            port = ss.getLocalPort();
            running = true;
            pool = Executors.newFixedThreadPool(4, r -> {
                Thread t = new Thread(r, "amtv-remote-w");
                t.setDaemon(true);
                return t;
            });
            Thread accept = new Thread(this::acceptLoop, "amtv-remote");
            accept.setDaemon(true);
            accept.start();
            Log.i(MainActivity.TAG, "remote server on :" + port);
            return true;
        } catch (IOException e) {
            Log.w(MainActivity.TAG, "remote start failed: " + e.getMessage());
            stop();
            return false;
        }
    }

    synchronized void stop() {
        running = false;
        ServerSocket ss = server;
        server = null;
        if (ss != null) {
            try { ss.close(); } catch (IOException ignored) {}
        }
        ExecutorService p = pool;
        pool = null;
        if (p != null) p.shutdownNow();
        Log.i(MainActivity.TAG, "remote server stopped");
    }

    private void acceptLoop() {
        while (running) {
            try {
                ServerSocket ss = server;
                if (ss == null || ss.isClosed()) break;
                Socket s = ss.accept();
                ExecutorService p = pool;
                if (p == null || p.isShutdown()) {
                    closeQuiet(s);
                    break;
                }
                p.execute(() -> serve(s));
            } catch (IOException e) {
                if (running) Log.w(MainActivity.TAG, "remote accept: " + e.getMessage());
            }
        }
    }

    private void serve(Socket s) {
        try {
            s.setSoTimeout(SOCKET_TIMEOUT_MS);
            InetAddress remote = s.getInetAddress();
            if (remote == null || (!remote.isSiteLocalAddress() && !remote.isLoopbackAddress())) {
                writeResp(s.getOutputStream(), 403, "Forbidden", "text/plain", "LAN only".getBytes(StandardCharsets.UTF_8));
                return;
            }
            InputStream in = new BufferedInputStream(s.getInputStream(), 2048);
            OutputStream out = s.getOutputStream();

            String reqLine = readLine(in, 512);
            if (reqLine == null || reqLine.isEmpty()) return;
            String[] parts = reqLine.split(" ");
            if (parts.length < 2) {
                writeJson(out, 400, "{\"ok\":false,\"err\":\"bad request\"}");
                return;
            }
            String method = parts[0];
            String rawPath = parts[1];
            int q = rawPath.indexOf('?');
            String path = q >= 0 ? rawPath.substring(0, q) : rawPath;

            Map<String, String> headers = new HashMap<>();
            int headerBytes = reqLine.length();
            for (int i = 0; i < MAX_HEADERS; i++) {
                String line = readLine(in, 1024);
                if (line == null || line.isEmpty()) break;
                headerBytes += line.length();
                if (headerBytes > MAX_HEADER_BYTES) {
                    writeJson(out, 431, "{\"ok\":false,\"err\":\"headers too large\"}");
                    return;
                }
                int colon = line.indexOf(':');
                if (colon > 0) {
                    headers.put(line.substring(0, colon).trim().toLowerCase(Locale.US), line.substring(colon + 1).trim());
                }
            }

            if (!validHost(headers.get("host"))) {
                writeJson(out, 403, "{\"ok\":false,\"err\":\"invalid host\"}");
                return;
            }

            if ("OPTIONS".equals(method)) {
                writeJson(out, 403, "{\"ok\":false,\"err\":\"cors disabled\"}");
                return;
            }

            if ("GET".equals(method) && ("/".equals(path) || "/index.html".equals(path))) {
                writeHtml(out, uiHtml);
                return;
            }
            if ("GET".equals(method) && "/manifest.json".equals(path)) {
                writeResp(out, 200, "OK", "application/manifest+json; charset=utf-8", MANIFEST_JSON);
                return;
            }
            if ("GET".equals(method) && "/icon.svg".equals(path)) {
                writeResp(out, 200, "OK", "image/svg+xml", ICON_SVG);
                return;
            }

            if (!path.startsWith("/api/")) {
                writeJson(out, 404, "{\"ok\":false,\"err\":\"not found\"}");
                return;
            }

            if (isRateLimited()) {
                writeJson(out, 429, "{\"ok\":false,\"err\":\"too many attempts\"}");
                return;
            }

            String got = headers.get("x-amtv-token");
            if (!checkToken(got)) {
                recordAuthFail();
                writeJson(out, 401, "{\"ok\":false,\"err\":\"unauthorized\"}");
                return;
            }

            if ("GET".equals(method) && "/api/state".equals(path)) {
                String json = handler.handleState();
                writeJson(out, 200, json != null ? json : "{\"ok\":false,\"err\":\"unavailable\"}");
                return;
            }

            if ("POST".equals(method) && "/api/action".equals(path)) {
                int len = 0;
                String cl = headers.get("content-length");
                if (cl != null) {
                    try { len = Integer.parseInt(cl); } catch (NumberFormatException e) { len = -1; }
                }
                if (len <= 0 || len > MAX_BODY_BYTES) {
                    writeJson(out, 400, "{\"ok\":false,\"err\":\"bad body size\"}");
                    return;
                }
                byte[] buf = readExact(in, len);
                if (buf == null) {
                    writeJson(out, 400, "{\"ok\":false,\"err\":\"incomplete body\"}");
                    return;
                }
                JSONObject body;
                try {
                    body = new JSONObject(new String(buf, StandardCharsets.UTF_8));
                } catch (Exception e) {
                    writeJson(out, 400, "{\"ok\":false,\"err\":\"invalid json\"}");
                    return;
                }
                String json = handler.handleAction(body);
                writeJson(out, 200, json != null ? json : "{\"ok\":false,\"err\":\"timeout\"}");
                return;
            }

            writeJson(out, 405, "{\"ok\":false,\"err\":\"method not allowed\"}");
        } catch (IOException ignored) {
        } finally {
            closeQuiet(s);
        }
    }

    private boolean validHost(String host) {
        if (host == null || host.isEmpty()) return false;
        String h = host.toLowerCase(Locale.US);
        String p = ":" + port;
        if (h.equals("127.0.0.1" + p) || h.equals("localhost" + p) || h.equals("127.0.0.1") || h.equals("localhost")) {
            return true;
        }
        String ip = lanIp();
        return ip != null && (h.equals(ip + p) || h.equals(ip));
    }

    private boolean checkToken(String candidate) {
        String cur = normalizeToken(token);
        String got = normalizeToken(candidate);
        if (got.isEmpty() || cur.isEmpty()) return false;
        return MessageDigest.isEqual(got.getBytes(StandardCharsets.UTF_8), cur.getBytes(StandardCharsets.UTF_8));
    }

    private boolean isRateLimited() {
        synchronized (authLock) {
            long now = System.currentTimeMillis();
            if (now - authWindowStart > AUTH_WINDOW_MS) {
                authFails = 0;
                authWindowStart = now;
                return false;
            }
            return authFails >= AUTH_FAIL_LIMIT;
        }
    }

    private void recordAuthFail() {
        synchronized (authLock) {
            long now = System.currentTimeMillis();
            if (now - authWindowStart > AUTH_WINDOW_MS) {
                authFails = 1;
                authWindowStart = now;
            } else {
                authFails++;
            }
        }
    }

    private static String readLine(InputStream in, int max) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream(128);
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') break;
            if (b != '\r') {
                buf.write(b);
                if (buf.size() > max) throw new IOException("line too long");
            }
        }
        if (b == -1 && buf.size() == 0) return null;
        return buf.toString("ISO-8859-1");
    }

    private static byte[] readExact(InputStream in, int len) throws IOException {
        byte[] buf = new byte[len];
        int off = 0;
        while (off < len) {
            int n = in.read(buf, off, len - off);
            if (n < 0) return null;
            off += n;
        }
        return buf;
    }

    private static void writeHtml(OutputStream out, byte[] body) throws IOException {
        String hdr = "HTTP/1.1 200 OK\r\n"
                + "Content-Type: text/html; charset=utf-8\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "Referrer-Policy: no-referrer\r\n"
                + "Content-Security-Policy: default-src 'self' 'unsafe-inline'; img-src 'self' https://*.mzstatic.com data:; connect-src 'self'\r\n"
                + "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
        out.write(body);
        out.flush();
    }

    private static void writeJson(OutputStream out, int code, String json) throws IOException {
        String reason = code == 200 ? "OK" : code == 400 ? "Bad Request" : code == 401 ? "Unauthorized"
                : code == 403 ? "Forbidden" : code == 404 ? "Not Found" : code == 429 ? "Too Many Requests" : "Error";
        writeResp(out, code, reason, "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
    }

    private static void writeResp(OutputStream out, int code, String reason, String type, byte[] body) throws IOException {
        String hdr = "HTTP/1.1 " + code + " " + reason + "\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "Referrer-Policy: no-referrer\r\n"
                + "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
        out.write(body);
        out.flush();
    }

    private static void closeQuiet(Socket s) {
        try { s.close(); } catch (IOException ignored) {}
    }

    /** Active private IPv4 address on Wi-Fi or Ethernet (no extra permissions needed). */
    static String lanIp() {
        try {
            String fallback = null;
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces == null) return null;
            for (NetworkInterface ni : Collections.list(ifaces)) {
                if (!ni.isUp() || ni.isLoopback() || ni.isVirtual()) continue;
                String name = ni.getName() == null ? "" : ni.getName().toLowerCase(Locale.US);
                for (InetAddress addr : Collections.list(ni.getInetAddresses())) {
                    if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress() || !addr.isSiteLocalAddress()) continue;
                    String ip = addr.getHostAddress();
                    if (name.startsWith("wlan") || name.startsWith("eth")) return ip;
                    if (fallback == null) fallback = ip;
                }
            }
            return fallback;
        } catch (SocketException e) {
            return null;
        }
    }

    // ---------------------------------------------------------------- Compact ISO 18004 QR Encoder (V1..V6, ECC-M, Byte)

    private static final int[] DATA_CW = { 0, 16, 28, 44, 64, 86, 108 };
    private static final int[] EC_PER_BLK = { 0, 10, 16, 26, 18, 24, 16 };
    private static final int[] BLOCKS = { 0, 1, 1, 1, 2, 2, 4 };

    /** Encodes text (up to 106 UTF-8 bytes) as "<size>:<0/1 row-major bits>" for local canvas rendering. */
    static String qrMatrix(String text) {
        if (text == null || text.isEmpty()) return "";
        byte[] data = text.getBytes(StandardCharsets.UTF_8);
        int ver = 0;
        for (int v = 1; v <= 6; v++) {
            if (data.length <= DATA_CW[v] - 2) { ver = v; break; }
        }
        if (ver == 0) return "";

        int dataCw = DATA_CW[ver], ecLen = EC_PER_BLK[ver], blocks = BLOCKS[ver];
        byte[] dc = new byte[dataCw];
        int bitPos = 0;
        bitPos = putBits(dc, bitPos, 0b0100, 4);                // Byte mode
        bitPos = putBits(dc, bitPos, data.length, 8);
        for (byte b : data) bitPos = putBits(dc, bitPos, b & 0xFF, 8);
        bitPos = putBits(dc, bitPos, 0, Math.min(4, dataCw * 8 - bitPos));
        while ((bitPos & 7) != 0) bitPos++;
        for (int i = bitPos >> 3, pad = 0; i < dataCw; i++, pad ^= 1) {
            dc[i] = (byte) (pad == 0 ? 0xEC : 0x11);
        }

        int blkData = dataCw / blocks;
        byte[][] dBlocks = new byte[blocks][blkData];
        byte[][] eBlocks = new byte[blocks][ecLen];
        byte[] gen = rsGenerator(ecLen);
        for (int b = 0; b < blocks; b++) {
            System.arraycopy(dc, b * blkData, dBlocks[b], 0, blkData);
            eBlocks[b] = rsRemainder(dBlocks[b], gen);
        }

        byte[] all = new byte[dataCw + blocks * ecLen];
        int p = 0;
        for (int i = 0; i < blkData; i++) for (int b = 0; b < blocks; b++) all[p++] = dBlocks[b][i];
        for (int i = 0; i < ecLen; i++) for (int b = 0; b < blocks; b++) all[p++] = eBlocks[b][i];

        int size = ver * 4 + 17;
        boolean[][] fn = new boolean[size][size];
        boolean[][] mod = new boolean[size][size];
        placeFinder(mod, fn, 0, 0);
        placeFinder(mod, fn, size - 7, 0);
        placeFinder(mod, fn, 0, size - 7);
        if (ver >= 2) placeAlign(mod, fn, size - 7, size - 7);
        for (int i = 8; i < size - 8; i++) {
            mod[6][i] = mod[i][6] = (i & 1) == 0;
            fn[6][i] = fn[i][6] = true;
        }
        mod[size - 8][8] = true;
        fn[size - 8][8] = true;
        for (int i = 0; i <= 8; i++) { fn[8][i] = fn[i][8] = true; }
        for (int i = size - 8; i < size; i++) { fn[8][i] = true; }
        for (int i = size - 7; i < size; i++) { fn[i][8] = true; }

        int bitIdx = 0, totalBits = all.length * 8;
        boolean up = true;
        for (int col = size - 1; col > 0; col -= 2) {
            if (col == 6) col--;
            for (int step = 0; step < size; step++) {
                int r = up ? (size - 1 - step) : step;
                for (int c = 0; c < 2; c++) {
                    int x = col - c;
                    if (!fn[r][x]) {
                        boolean dark = bitIdx < totalBits && (((all[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) != 0);
                        mod[r][x] = dark;
                        bitIdx++;
                    }
                }
            }
            up = !up;
        }

        int bestMask = 0, bestPen = Integer.MAX_VALUE;
        boolean[][] best = null;
        for (int m = 0; m < 8; m++) {
            boolean[][] cand = applyMask(mod, fn, m);
            placeFormat(cand, m);
            int pen = penalty(cand);
            if (pen < bestPen) { bestPen = pen; bestMask = m; best = cand; }
        }

        StringBuilder sb = new StringBuilder(size * size + 4);
        sb.append(size).append(':');
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) sb.append(best[r][c] ? '1' : '0');
        }
        return sb.toString();
    }

    private static int putBits(byte[] out, int pos, int val, int n) {
        for (int i = n - 1; i >= 0; i--) {
            if (((val >> i) & 1) != 0) out[pos >> 3] |= (byte) (1 << (7 - (pos & 7)));
            pos++;
        }
        return pos;
    }

    private static void placeFinder(boolean[][] m, boolean[][] fn, int top, int left) {
        int s = m.length;
        for (int r = -1; r <= 7; r++) {
            for (int c = -1; c <= 7; c++) {
                int rr = top + r, cc = left + c;
                if (rr < 0 || rr >= s || cc < 0 || cc >= s) continue;
                fn[rr][cc] = true;
                boolean border = r == 0 || r == 6 || c == 0 || c == 6;
                boolean inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
                m[rr][cc] = (r >= 0 && r <= 6 && c >= 0 && c <= 6) && (border || inner);
            }
        }
    }

    private static void placeAlign(boolean[][] m, boolean[][] fn, int cy, int cx) {
        for (int r = -2; r <= 2; r++) {
            for (int c = -2; c <= 2; c++) {
                fn[cy + r][cx + c] = true;
                m[cy + r][cx + c] = Math.max(Math.abs(r), Math.abs(c)) != 1;
            }
        }
    }

    private static boolean[][] applyMask(boolean[][] mod, boolean[][] fn, int mask) {
        int s = mod.length;
        boolean[][] out = new boolean[s][s];
        for (int r = 0; r < s; r++) {
            for (int c = 0; c < s; c++) {
                boolean inv = false;
                if (!fn[r][c]) {
                    switch (mask) {
                        case 0: inv = ((r + c) & 1) == 0; break;
                        case 1: inv = (r & 1) == 0; break;
                        case 2: inv = c % 3 == 0; break;
                        case 3: inv = (r + c) % 3 == 0; break;
                        case 4: inv = (((r / 2) + (c / 3)) & 1) == 0; break;
                        case 5: inv = ((r * c) & 1) + (r * c) % 3 == 0; break;
                        case 6: inv = ((((r * c) & 1) + (r * c) % 3) & 1) == 0; break;
                        case 7: inv = ((((r + c) & 1) + (r * c) % 3) & 1) == 0; break;
                    }
                }
                out[r][c] = mod[r][c] ^ inv;
            }
        }
        return out;
    }

    private static void placeFormat(boolean[][] m, int mask) {
        int data = mask;                                        // ECC-M indicator = 00
        int rem = data << 10;
        for (int i = 14; i >= 10; i--) {
            if (((rem >> i) & 1) != 0) rem ^= 0x537 << (i - 10);
        }
        int bits = ((data << 10) | rem) ^ 0x5412;
        int s = m.length;
        for (int i = 0; i <= 5; i++) m[8][i] = ((bits >> (14 - i)) & 1) != 0;
        m[8][7] = ((bits >> 8) & 1) != 0;
        m[8][8] = ((bits >> 7) & 1) != 0;
        m[7][8] = ((bits >> 6) & 1) != 0;
        for (int i = 0; i <= 5; i++) m[5 - i][8] = ((bits >> (5 - i)) & 1) != 0;
        for (int i = 0; i <= 6; i++) m[s - 1 - i][8] = ((bits >> (14 - i)) & 1) != 0;
        for (int i = 0; i <= 7; i++) m[8][s - 8 + i] = ((bits >> (7 - i)) & 1) != 0;
    }

    private static int penalty(boolean[][] m) {
        int s = m.length, pen = 0, dark = 0;
        for (int r = 0; r < s; r++) {
            int runR = 1, runC = 1;
            for (int c = 0; c < s; c++) {
                if (m[r][c]) dark++;
                if (c > 0) {
                    if (m[r][c] == m[r][c - 1]) runR++; else { if (runR >= 5) pen += runR - 2; runR = 1; }
                    if (m[c][r] == m[c - 1][r]) runC++; else { if (runC >= 5) pen += runC - 2; runC = 1; }
                }
                if (r > 0 && c > 0 && m[r][c] == m[r - 1][c] && m[r][c] == m[r][c - 1] && m[r][c] == m[r - 1][c - 1]) pen += 3;
            }
            if (runR >= 5) pen += runR - 2;
            if (runC >= 5) pen += runC - 2;
        }
        int pct = Math.abs(dark * 100 / (s * s) - 50) / 5;
        return pen + pct * 10;
    }

    private static int gfMul(int x, int y) {
        int r = 0;
        for (int i = 7; i >= 0; i--) {
            r = (r << 1) ^ ((r >> 7) * 0x11D);
            if (((y >> i) & 1) != 0) r ^= x;
        }
        return r & 0xFF;
    }

    private static byte[] rsGenerator(int deg) {
        byte[] g = new byte[deg];
        g[deg - 1] = 1;
        int root = 1;
        for (int i = 0; i < deg; i++) {
            for (int j = 0; j < deg; j++) {
                g[j] = (byte) (gfMul(g[j] & 0xFF, root) ^ (j + 1 < deg ? (g[j + 1] & 0xFF) : 0));
            }
            root = gfMul(root, 2);
        }
        return g;
    }

    private static byte[] rsRemainder(byte[] data, byte[] gen) {
        byte[] r = new byte[gen.length];
        for (byte b : data) {
            int f = (b ^ r[0]) & 0xFF;
            System.arraycopy(r, 1, r, 0, r.length - 1);
            r[r.length - 1] = 0;
            for (int i = 0; i < gen.length; i++) r[i] ^= (byte) gfMul(gen[i] & 0xFF, f);
        }
        return r;
    }
}

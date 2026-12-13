package vn.anhson.safemap;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** Đối chiếu với bản web: cùng đầu vào phải ra cùng chỉ số R và mức cảnh báo. */
public class RiskCalcTest {
    @Test public void matchesWebExample() {
        // Trang Tổng quan v4.3: mưa 24h 57,8 mm, đỉnh 5,4 mm/h, dốc trung bình (W=7), 5 báo cáo xác thực → R = 6,4
        double r = RiskCalc.risk(57.8, 5.4, 7, 5);
        assertEquals(6.4, r, 1e-9);
        assertEquals("watch", RiskCalc.levelKey(r));
    }

    @Test public void thresholds() {
        assertEquals("safe", RiskCalc.levelKey(3.9));
        assertEquals("watch", RiskCalc.levelKey(4.0));
        assertEquals("watch", RiskCalc.levelKey(6.9));
        assertEquals("danger", RiskCalc.levelKey(7.0));
    }

    @Test public void heavyRainIsDanger() {
        // 160 mm/24h (W_mưa = 10), dốc đứng (W=9), 4 báo cáo (W=8) → 4 + 3,15 + 2 = 9,2
        assertEquals(9.2, RiskCalc.risk(160, 60, 9, 4), 1e-9);
    }

    @Test public void next24hPicksCurrentHour() {
        String[] t = new String[30];
        double[] mm = new double[30];
        for (int i = 0; i < 30; i++) { t[i] = String.format("2026-12-09T%02d:00", i % 24); mm[i] = 1; }
        // giả lập: 6 giờ đầu là hôm qua, bắt đầu tính từ 06:00
        for (int i = 0; i < 30; i++) t[i] = (i < 24 ? "2026-12-09T" : "2026-12-10T") + String.format("%02d:00", i % 24);
        mm[10] = 12.5;
        RiskCalc.Rain rain = RiskCalc.next24h(t, mm, "2026-12-09T06:00");
        assertEquals(23 + 12.5, rain.rain24, 1e-9);
        assertEquals(12.5, rain.maxIntensity, 1e-9);
    }

    @Test public void vietnamHourKey() {
        // 2026-12-09 10:30 UTC → 17:00 giờ Việt Nam
        long ms = java.time.Instant.parse("2026-12-09T10:30:00Z").toEpochMilli();
        assertEquals("2026-12-09T17:00", RiskCalc.vietnamHourKey(ms));
    }

    @Test public void vnDecimal() {
        assertEquals("6,4", RiskCalc.vn(6.4));
    }
}

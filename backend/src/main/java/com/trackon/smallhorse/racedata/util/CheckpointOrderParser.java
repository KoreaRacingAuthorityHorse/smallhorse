package com.trackon.smallhorse.racedata.util;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * 마사회 구간 통과 순위 표기(race_corner_order.order_raw)를 마번별 순위로 바꾼다.
 *
 * <pre>
 * (^4,5,11),(6,8,10),7,(2,9),1,3
 * </pre>
 * 괄호 안은 거의 나란히 달린 무리라 같은 순위로 본다(동순위 방식: 3두 무리 다음은 4위).
 * 무리·마번 사이의 , - = ≡ 는 거리 차이를 뜻할 뿐이라 순위 계산에는 쓰지 않고, ^ * 같은 표시도 무시한다.
 */
public final class CheckpointOrderParser {

    private CheckpointOrderParser() {
    }

    /** 마번 → 순위(1부터). 표기에 없는 마번(출전취소·주행중지 등)은 결과에 없다. */
    public static Map<Integer, Integer> parse(String orderRaw) {
        Map<Integer, Integer> ranks = new HashMap<>();
        if (orderRaw == null) {
            return ranks;
        }
        int ahead = 0; // 지금까지 센 말 수
        int i = 0;
        int n = orderRaw.length();
        while (i < n) {
            char c = orderRaw.charAt(i);
            if (c == '(') {
                int close = orderRaw.indexOf(')', i);
                if (close < 0) {
                    close = n;
                }
                int rank = ahead + 1;
                for (int chulNo : numbers(orderRaw.substring(i + 1, close))) {
                    ranks.put(chulNo, rank);
                    ahead++;
                }
                i = close + 1;
            } else if (Character.isDigit(c)) {
                int j = i;
                while (j < n && Character.isDigit(orderRaw.charAt(j))) {
                    j++;
                }
                ranks.put(Integer.parseInt(orderRaw.substring(i, j)), ++ahead);
                i = j;
            } else {
                i++;
            }
        }
        return ranks;
    }

    private static int[] numbers(String group) {
        return Arrays.stream(group.split("[^0-9]+"))
                .filter(s -> !s.isEmpty())
                .mapToInt(Integer::parseInt)
                .toArray();
    }
}

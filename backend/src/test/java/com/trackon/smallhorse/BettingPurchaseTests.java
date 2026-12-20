package com.trackon.smallhorse;

import static org.awaitility.Awaitility.await;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;

import com.trackon.smallhorse.auth.JwtService;
import com.trackon.smallhorse.betting.domain.BetType;
import com.trackon.smallhorse.betting.dto.BettingDtos.Line;
import com.trackon.smallhorse.betting.dto.BettingDtos.PurchaseListItem;
import com.trackon.smallhorse.betting.dto.BettingDtos.PurchasePage;
import com.trackon.smallhorse.betting.dto.BettingDtos.PurchaseRequest;
import com.trackon.smallhorse.betting.dto.BettingDtos.PurchaseResponse;
import com.trackon.smallhorse.betting.dto.BettingDtos.RaceKind;
import com.trackon.smallhorse.betting.dto.BettingDtos.Selection;
import com.trackon.smallhorse.betting.domain.BetPurchaseMode;
import com.trackon.smallhorse.betting.dto.BettingDtos.Slot;
import com.trackon.smallhorse.betting.dto.BettingDtos.Ticket;
import com.trackon.smallhorse.betting.service.BettingService;
import com.trackon.smallhorse.user.UserService;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = "app.betting.enabled=true")
class BettingPurchaseTests {
    @Autowired private WebApplicationContext context;
    @Autowired private JdbcClient jdbc;
    @Autowired private JwtService tokens;
    @Autowired private ObjectMapper json;
    @Autowired private BettingService betting;
    @Autowired private UserService users;
    @Autowired private PlatformTransactionManager transactionManager;

    private final String fixture = UUID.randomUUID().toString();
    private final List<Long> userIds = new ArrayList<>();
    private long userId;
    private Long raceId;
    private MockMvc mvc;

    @BeforeEach
    void createFixtures() {
        userId = createUser();
        raceId = jdbc.sql("""
                insert into racing.race (meet_code, race_date, race_no, distance_m, scheduled_start)
                values (1, date '2100-01-01' + cast(:userId as integer), 1, 1000, now() + interval '1 day')
                returning race_id
                """).param("userId", userId).query(Long.class).single();
        jdbc.sql("insert into racing.horse (hr_no, name) values (:fixture, 'Purchase test horse')")
                .param("fixture", fixture).update();
        jdbc.sql("""
                insert into racing.race_entry (race_id, chul_no, hr_no, horse_name, status_code)
                values (:raceId, 1, :fixture, 'Purchase test horse', 'ENTERED')
                """).param("raceId", raceId).param("fixture", fixture).update();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void purchasesAndReplaysTheSameRequestWithOneDebit() throws Exception {
        PurchaseResponse purchase = submit(userId, 100);
        PurchaseResponse replay = submit(userId, 100);

        assertThat(purchase.id()).isNotBlank();
        assertThat(purchase.totalStake()).isEqualTo(100);
        assertThat(purchase.balance()).isEqualTo(900);
        assertThat(replay.id()).isEqualTo(purchase.id());
        assertThat(replay.totalStake()).isEqualTo(purchase.totalStake());
        assertThat(replay.slots()).isEqualTo(purchase.slots());
        assertThat(replay.balance()).isEqualTo(900);
        assertStoredPurchase(userId, purchase, 100);
    }

    @Test
    void rejectsPurchaseWhenEntryStatusIsUnknown() throws Exception {
        jdbc.sql("insert into racing.entry_status (status_code, name_ko, refundable) values (:code, :name, false)")
                .param("code", fixture).param("name", "Test status " + fixture).update();
        jdbc.sql("update racing.race_entry set status_code=:code where race_id=:raceId and chul_no=1")
                .param("code", fixture).param("raceId", raceId).update();

        mvc.perform(post("/api/betting/purchases")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(Long.toString(userId), "Purchase test user"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(purchaseRequest(100))))
                .andExpect(status().isConflict());
        assertThat(balance(userId)).isEqualTo(1_000);
    }

    @Test
    void rejectsDuplicateTicketOrdersAndPositionsForBetTypesWithoutPositions() throws Exception {
        var duplicateIds = new PurchaseRequest(fixture, raceId, RaceKind.UPCOMING, List.of(
                new Slot(1, BetPurchaseMode.INDIVIDUAL, List.of(
                        new Ticket(1, BetType.WIN, List.of(new Selection(1, null)), 100),
                        new Ticket(1, BetType.WIN, List.of(new Selection(1, null)), 100)))), false);
        var unexpectedPosition = new PurchaseRequest(fixture, raceId, RaceKind.UPCOMING, List.of(
                new Slot(1, BetPurchaseMode.INDIVIDUAL, List.of(
                        new Ticket(1, BetType.WIN, List.of(new Selection(1, 1)), 100)))), false);

        mvc.perform(post("/api/bet-purchases")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(Long.toString(userId), "Purchase test user"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(duplicateIds)))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/bet-purchases")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(Long.toString(userId), "Purchase test user"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(unexpectedPosition)))
                .andExpect(status().isBadRequest());
        assertThat(balance(userId)).isEqualTo(1_000);
    }

    @Test
    void simultaneousRetriesReturnTheSamePurchaseWithOneDebit() throws Exception {
        ExecutorService requests = Executors.newSingleThreadExecutor();
        var transaction = transactionManager.getTransaction(new DefaultTransactionDefinition());
        try {
            PurchaseResponse purchase = submit(userId, 100);
            var retry = requests.submit(() -> submit(userId, 100));

            // Hold the first commit until PostgreSQL confirms the retry is waiting on it.
            await().pollInSameThread().atMost(Duration.ofSeconds(10)).until(() -> jdbc.sql("""
                    select exists (
                        select 1 from pg_locks
                        where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))
                    )
                    """).query(Boolean.class).single());
            transactionManager.commit(transaction);

            PurchaseResponse replay = retry.get(10, TimeUnit.SECONDS);
            assertThat(replay.id()).isEqualTo(purchase.id());
            assertThat(purchase.balance()).isEqualTo(900);
            assertThat(replay.balance()).isEqualTo(900);
            assertStoredPurchase(userId, purchase, 100);
        } finally {
            if (!transaction.isCompleted()) {
                transactionManager.rollback(transaction);
            }
            requests.shutdownNow();
        }
    }

    @Test
    void twoUsersCreateIndependentPurchases() throws Exception {
        long otherUserId = createUser();
        PurchaseResponse firstPurchase = submit(userId, 100);
        PurchaseResponse secondPurchase = submit(otherUserId, 200);

        assertStoredPurchase(userId, firstPurchase, 100);
        assertStoredPurchase(otherUserId, secondPurchase, 200);
        assertThat(firstPurchase.id()).isEqualTo(fixture);
        assertThat(secondPurchase.id()).isNotEqualTo(firstPurchase.id());
    }

    @Test
    void raceHistoryPaginatesPurchasesThatShareTheSameTimestamp() throws Exception {
        List<String> expectedIds = jdbc.sql("""
                insert into racing.bet_purchase (purchase_id, user_id, request_hash,
                                                 race_id, race_kind, total_stake, status, created_at)
                select cast(md5(concat(:fixture, n)) as uuid), :userId, repeat('a', 64),
                       race.race_id, 'UPCOMING', 100, 'PENDING',
                       timestamptz '2026-12-03 19:00:00.123456+09:00'
                from racing.race cross join generate_series(1, 40) as n
                where race.race_id=:raceId
                returning cast(purchase_id as text)
                """).param("fixture", fixture).param("userId", userId).param("raceId", raceId)
                .query(String.class).list().stream().sorted(Comparator.reverseOrder()).toList();

        PurchasePage first = raceHistory(null);
        assertThat(first.totalElements()).isEqualTo(40);
        assertThat(first.items()).extracting(PurchaseListItem::id).containsExactlyElementsOf(expectedIds.subList(0, 20));
        assertThat(first.nextCursor()).isEqualTo("2026-12-03T10:00:00.123456Z," + expectedIds.get(19));

        PurchasePage second = raceHistory(first.nextCursor());
        assertThat(second.items()).extracting(PurchaseListItem::id).containsExactlyElementsOf(expectedIds.subList(20, 40));
        assertThat(second.nextCursor()).isNull();
    }

    @Test
    void purchaseHistoryUsesKoreanDateBoundariesAsExclusiveInstants() throws Exception {
        LocalDate from = LocalDate.of(2026, 12, 3);
        List<String> expectedIds = jdbc.sql("""
                insert into racing.bet_purchase (purchase_id, user_id, request_hash,
                                                 race_id, race_kind, total_stake, status, created_at)
                select cast(md5(concat(:fixture, n)) as uuid), :userId, repeat('a', 64),
                       race.race_id, 'UPCOMING', 100, 'PENDING',
                       cast(sample.created_at as timestamptz)
                from racing.race cross join (values
                    (1, '2026-12-02 14:59:59.999999+00'),
                    (2, '2026-12-02 15:00:00+00'),
                    (3, '2026-12-03 14:59:59.999999+00'),
                    (4, '2026-12-03 15:00:00+00')) as sample(n, created_at)
                where race.race_id=:raceId
                returning cast(purchase_id as text)
                """).param("fixture", fixture).param("userId", userId).param("raceId", raceId)
                .query(String.class).list();

        PurchasePage page = purchaseHistory(from, from);
        assertThat(page.totalElements()).isEqualTo(2);
        assertThat(page.items()).extracting(PurchaseListItem::id)
                .containsExactlyInAnyOrder(expectedIds.get(1), expectedIds.get(2));
    }

    private PurchasePage purchaseHistory(LocalDate from, LocalDate to) throws Exception {
        byte[] response = mvc.perform(get("/api/bet-purchases")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(Long.toString(userId), "Purchase test user"))
                        .param("page", "0").param("size", "20").param("sort", "OLDEST")
                        .param("dateBasis", "PURCHASE").param("from", from.toString()).param("to", to.toString()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        return json.readValue(response, PurchasePage.class);
    }

    private PurchasePage raceHistory(String cursor) throws Exception {
        var request = get("/api/bet-purchases")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(Long.toString(userId), "Purchase test user"))
                .param("raceId", raceId.toString()).param("page", "0").param("size", "20")
                .param("sort", "RECENT").param("includeCombinations", "true");
        if (cursor != null) request.param("cursor", cursor);
        byte[] response = mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        return json.readValue(response, PurchasePage.class);
    }

    @Test
    void reloginCommitPreservesBalanceFromOverlappingPurchase() {
        var member = users.get(userId);
        String email = fixture + "@relogin.example.test";
        String name = "Updated profile";
        String picture = "https://example.test/avatar.png";
        ExecutorService purchaseExecutor = Executors.newSingleThreadExecutor();
        PurchaseResponse purchase;
        try {
            purchase = new TransactionTemplate(transactionManager).execute(status -> {
                var loggedIn = users.loginIfMember(member.getProvider(), member.getProviderId(), email, name, picture)
                        .orElseThrow();
                assertThat(loggedIn.getPointBalance()).isEqualTo(1000);

                // Keep the login transaction open until the purchase commits on another thread.
                return CompletableFuture.supplyAsync(() -> betting.purchase(userId, purchaseRequest(100)), purchaseExecutor)
                        .orTimeout(15, TimeUnit.SECONDS).join();
            });
        } finally {
            purchaseExecutor.shutdownNow();
        }

        var reloaded = users.get(userId);
        assertThat(reloaded.getEmail()).isEqualTo(email);
        assertThat(reloaded.getName()).isEqualTo(name);
        assertThat(reloaded.getProfileImageUrl()).isEqualTo(picture);
        assertThat(reloaded.getLastLoginAt()).isNotNull();
        assertThat(purchase.balance()).isEqualTo(900);
        assertStoredPurchase(userId, purchase, 100);
    }

    private long createUser() {
        String account = UUID.randomUUID().toString();
        long id = jdbc.sql("""
                insert into racing.users (provider, provider_id, email, nickname, role, status,
                                          point_balance, terms_agreed_at, created_at, updated_at)
                values ('GOOGLE', :account, :email, :nickname, 'USER', 'ACTIVE', 1000, now(), now(), now())
                returning id
                """).param("account", account).param("email", account + "@example.test")
                .param("nickname", account.substring(0, 24)).query(Long.class).single();
        userIds.add(id);
        return id;
    }

    private void assertStoredPurchase(long buyerId, PurchaseResponse response, long stake) {
        assertThat(jdbc.sql(
                "select total_stake from racing.bet_purchase where user_id=:userId and purchase_id=cast(:id as uuid)")
                .param("userId", buyerId).param("id", response.id())
                .query(Long.class).single()).isEqualTo(stake);
        assertThat(response.slots()).hasSize(1);
        assertThat(response.slots().get(0).tickets()).hasSize(1);
        assertThat(response.slots().get(0).tickets().get(0).unitStake()).isEqualTo(stake);
        assertThat(jdbc.sql(
                "select count(*) from racing.bet_ticket_selection s join racing.bet_ticket t on t.ticket_id=s.ticket_id where t.purchase_id=cast(:id as uuid) and s.chul_no=1")
                .param("id", response.id()).query(Long.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select point_balance from racing.users where id=:userId")
                .param("userId", buyerId).query(Long.class).single()).isEqualTo(1000 - stake);
        assertThat(jdbc.sql("select count(*) from racing.bet_purchase where user_id=:userId")
                .param("userId", buyerId).query(Long.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select delta, balance_after, reference_id from racing.point_ledger where user_id=:userId")
                .param("userId", buyerId)
                .query((rs, row) -> new LedgerDebit(rs.getLong("delta"), rs.getLong("balance_after"),
                        rs.getString("reference_id"))).list())
                .containsExactly(new LedgerDebit(-stake, 1000 - stake, response.id()));
    }

    private long balance(long userId) {
        return jdbc.sql("select point_balance from racing.users where id=:user")
                .param("user", userId).query(Long.class).single();
    }

    private record LedgerDebit(long delta, long balanceAfter, String referenceId) {}

    private PurchaseRequest purchaseRequest(long stake) {
        return new PurchaseRequest(fixture, raceId, RaceKind.UPCOMING, List.of(
                new Slot(1, BetPurchaseMode.INDIVIDUAL, List.of(
                        new Ticket(1, BetType.WIN, List.of(new Selection(1, null)), stake)))), false);
    }

    private PurchaseResponse submit(long buyerId, long stake) throws Exception {
        String token = tokens.issue(Long.toString(buyerId), "Purchase test user");
        PurchaseRequest original = purchaseRequest(stake);
        String purchaseId = buyerId == userId ? fixture
                : UUID.nameUUIDFromBytes((fixture + ":" + buyerId)
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
        byte[] request = json.writeValueAsBytes(new PurchaseRequest(
                purchaseId, original.raceId(), original.raceKind(),
                original.slots(), original.allowDuplicateTickets()));
        byte[] response = mvc.perform(post("/api/bet-purchases")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        return json.readValue(response, PurchaseResponse.class);
    }

    @AfterEach
    void removeFixtures() {
        for (long userId : userIds) {
            jdbc.sql("delete from racing.bet_ticket_selection where ticket_id in (select ticket_id from racing.bet_ticket where purchase_id in (select purchase_id from racing.bet_purchase where user_id=:userId))")
                    .param("userId", userId).update();
            jdbc.sql("delete from racing.bet_ticket where purchase_id in (select purchase_id from racing.bet_purchase where user_id=:userId)")
                    .param("userId", userId).update();
            jdbc.sql("delete from racing.bet_purchase_slot where purchase_id in (select purchase_id from racing.bet_purchase where user_id=:userId)")
                    .param("userId", userId).update();
            jdbc.sql("delete from racing.point_ledger where user_id=:userId").param("userId", userId).update();
            jdbc.sql("delete from racing.bet_purchase where user_id=:userId").param("userId", userId).update();
            jdbc.sql("delete from racing.users where id=:userId").param("userId", userId).update();
        }
        if (raceId != null) {
            jdbc.sql("delete from racing.race where race_id=:raceId").param("raceId", raceId).update();
            jdbc.sql("delete from racing.horse where hr_no=:fixture").param("fixture", fixture).update();
            jdbc.sql("delete from racing.entry_status where status_code=:fixture")
                    .param("fixture", fixture).update();
        }
    }
}

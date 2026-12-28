# 파트너(재위탁 업체) 포털 설계

> 상태: **설계 · 개념 예시만**. 아직 구현하지 않음. 예시 화면은 `portal-demo.html`이고 데이터는 파일 안에 있는 가짜 값이에요.
> 기존 고객 진행 페이지(`status.html`, `supabase/58_client_portal.sql`)를 그대로 살리고, 그 위에 "업체 → 고객사 → 프로젝트" 묶음을 한 층 더 얹는 방식이에요.

## 1. 상황

```
우리(IM Genesis)
 └─ A (파트너 · 재위탁 업체)  ← 링크 1개로 전부 봄
     ├─ a (A의 고객사)  ── 프로젝트 1 · 2 · 3 · 4
     ├─ b (A의 고객사)  ── 프로젝트 1 · 2
     ├─ c (A의 고객사)  ── 프로젝트 1 · 2 · 3 (완료 포함)
     └─ d (A의 고객사)  ── 프로젝트 1 · 2
```

- A는 a·b에게 일을 따서 우리에게 맡기는 회사예요. 돈은 A와 우리 사이에서만 오가요.
- A에게는 **파트너 링크 1개**를 줘요. 링크를 열면 a·b의 모든 프로젝트 현황을 볼 수 있어요.
- A가 원하면 a·b에게는 **그 고객사 것만**, 또는 **프로젝트 하나만** 보이는 링크를 따로 줄 수 있어요. 이 링크는 기존 `status.html`이에요.

## 2. 링크(권한) 3단계

| 링크 | 누구에게 | 보이는 것 | 안 보이는 것 |
|---|---|---|---|
| 파트너 링크 `portal.html?t=` | A | a·b 모든 프로젝트, A가 할 일, 일정, 정산(A↔우리) | 다른 파트너 |
| 고객사 링크 `portal.html?c=` (선택) | a | a의 프로젝트만 | b, 정산, A의 메모 |
| 프로젝트 링크 `status.html?t=` (지금 있음) | a 담당자 | 그 프로젝트 하나 | 나머지 전부 |

- 링크는 지금처럼 추측할 수 없는 UUID 토큰으로 만들어요. 토큰을 새로 발급하면 옛 링크는 끊겨요.
- **화이트라벨**: 파트너마다 `white_label` 옵션을 둬요. 켜면 a·b에게 가는 링크에는 우리 회사명 대신 A 이름과 로고가 나와요. 재위탁에서는 보통 고객사가 하청 사실을 모르길 원하기 때문이에요.

## 3. 데이터 구조 (추가분만)

```sql
-- 파트너 (A)
create table aim.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,                 -- 브릿지웍스
  contact_name text, contact_phone text, contact_email text,
  portal_token uuid not null default gen_random_uuid() unique,   -- 파트너 링크
  white_label boolean not null default false,
  logo_path text,                     -- 화이트라벨용 로고
  created_at timestamptz default now(), deleted_at timestamptz
);

-- 고객사 (a, b) — 파트너 밑. 우리 직접 고객이면 partner_id 없음
create table aim.client_orgs (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid references aim.partners(id),
  name text not null, note text,
  portal_token uuid default gen_random_uuid() unique,           -- 고객사 링크 (선택)
  created_at timestamptz default now(), deleted_at timestamptz
);

-- 기존 프로젝트(requests)에 두 칸만 추가
alter table aim.requests add column partner_id uuid references aim.partners(id);
alter table aim.requests add column client_org_id uuid references aim.client_orgs(id);
alter table aim.requests add column target_date date;      -- 최종 마감(오픈·납품 예정일)
-- 단계별 목표일은 기존 stage_due(템플릿) 사용
```

- 정산은 이미 있는 계약·청구·입금 데이터에 `partner_id`를 붙여서 업체별로 합쳐요. **A가 a·b에게 받는 금액(재판매가)은 저장하지 않아요.**
- 기존 `client_items`(고객님께 필요한 것 / 우리가 할 일), `deliverables`(정기 납품물), `client_comments`(소식·대화)는 그대로 써요. 대시보드는 이걸 모아서 계산하기만 해요.

## 4. 공개 함수 (링크로만 접근)

```
partner_portal(p_token uuid) returns jsonb
  → { partner, clients:[{id,name,note}],
      projects:[{id, client_org_id, name, type, stages, cur, stage_due, target_date,
                 status, why, batch:{label,done,total},
                 asks:[{t, since, deadline}],          -- 업체 차례 (client_items side='client' 미완료)
                 ours:[{t, due}],                      -- 저희 차례
                 news:[{at, body}] (최근 3개),
                 project_token}],                      -- 업체용 프로젝트 링크 만들 때
      money:[{client_org_id, contract, billed, paid}] }
client_portal(p_token uuid)  → 같은 모양, 그 고객사 것만 · money 없음
```

- 기존 `public_status(p_token)`처럼 `security definer`로 만들고, 토큰이 맞을 때만 돌려줘요.
- 파트너가 남기는 글·자료는 `client_comments.author = 'partner'`로 저장하고, 직원 알림(aim-notify)도 지금처럼 보내요.

## 5. 상태 계산 규칙 (서버에서 한 번 계산)

| 상태 | 조건 | 표시 |
|---|---|---|
| **지연** (빨강) | 지금 단계 목표일이나 최종 마감이 지났는데, 업체 쪽에서 기다리는 자료가 없음 → 우리 책임 | "저희 쪽 일정이 N일 밀렸어요 — ○일까지" |
| **자료 대기** (보라) | 목표일이 지났거나 막혀 있는데, 업체 차례 요청이 남아 있음 → 업체 쪽 차례 | "로고 원본을 N일째 기다리고 있어요" |
| **주의** (주황) | 마감이 3일 안에 있음, 또는 업체 확인을 3일 넘게 기다림 | "오픈 이틀 전 — ○일까지 의견 주시면…" |
| **정상** (초록) | 위에 해당 없음 | 지금 하고 있는 일 한 줄 |
| **완료** | 마지막 단계 끝 / 정기 작업은 이번 회차 모두 납품 | |

- **누구 차례인지를 꼭 나눠서 보여 줘요.** A는 a·b에게 재촉해야 할 일과 우리에게 따질 일을 구분해야 하기 때문이에요.
- "왜" 한 줄(`why`)은 직원이 직접 쓸 수 있게 하고, 비어 있으면 위 규칙으로 자동 문장을 만들어요.

## 6. 첫 화면 (대시보드) 구성 — `portal-demo.html`

1. **인사말 한 줄 요약**: "업체 4곳 · 프로젝트 10개 · 확인해 주실 일 7건 · 3개가 늦어지는 중"
2. **숫자 타일 5개**: 진행 중 / 확인해 주실 일 / 늦어지는 프로젝트 / 주의 / 7일 안 마감. 누르면 아래 목록이 그 조건으로 걸러져요.
3. **지금 확인해 주실 일**: 모든 프로젝트의 "업체 차례" 요청을 마감 임박 → 오래 기다린 순으로 정렬해요. "8일째"처럼 기다린 날을 크게 보여 줘요.
4. **업체별 한눈에**: 고객사마다 작은 카드 하나에 프로젝트 상태 점(빨강·보라·주황·초록·회색), "진행 4 · 늦어짐 1 · 확인할 일 3"을 보여 줘요. 고객사가 많아져도 한 줄에서 어디가 문제인지 보여요. 누르면 그 고객사만 걸러지고, 다시 누르면 전체로 돌아가요.
5. **업체별 프로젝트 카드**: 탭(전체 / a / b)으로 고르고, 늦은 것이 위로 와요. 카드마다 단계 막대(정기 작업은 납품 n/N), 마감 D-day, "왜" 한 줄이 있어요.
6. **오른쪽**: 앞으로 2주 일정(같은 날 같은 프로젝트는 한 줄), 최근 소식, 정산(A↔우리, 만원 단위).
7. **카드를 누르면 상세 패널**: 단계별 목표일, 요청사항(업체 차례 / 저희 차례), 소식, "업체용 링크 복사"(화이트라벨 선택)가 나와요.

## 6-1. 누르면 어떻게 보이나 (정함)

- **PC**: 카드를 누르면 오른쪽에 요약 패널(상태 · 단계 · 업체 차례/저희 차례 · 소식). 목록·필터를 그대로 둔 채 여러 프로젝트를 빠르게 비교해요.
- **패널 아래 "전체 진행 페이지 열기"**: 기존 진행 페이지(status.html)가 열려요. 자료 보내기 · 글 남기기 · 단계별 기록은 여기서 해요. 화이트라벨이 켜져 있으면 저희 메뉴·로고·바닥글·이메일을 숨기고 파트너 이름으로 보여요.
- **휴대폰**: 패널이 아래에서 올라오고, **뒤로 가기를 누르면 패널만 닫혀요**(주소에 `#p=프로젝트` 기록). 진행 페이지에서 돌아오면 보던 패널·탭·필터가 그대로 있어요.
- 예시: `portal-demo.html` → `status.html?demo=portal&p=a2&wl=1`. 예시 데이터는 `assets/portal-demo-data.js` 하나를 두 페이지가 같이 써요.

## 7. 관리자 화면에 필요한 것 (구현 때)

- 파트너 목록: 추가, 링크 복사·재발급, 화이트라벨 켜기
- 파트너 밑에 고객사 추가
- 프로젝트 등록·수정에 "파트너 / 고객사" 고르는 칸 추가 (기존 프로젝트는 비워 두면 지금처럼 직접 고객)
- 프로젝트 카드에 "왜" 한 줄, 최종 마감일 칸 추가
- 주간 요약 메일(선택): 매주 월요일 A에게 "확인해 주실 일 · 늦어지는 프로젝트"를 메일로 보내요. 기존 pg_cron과 aim-notify를 재사용해요.

## 8. 다른 프로그램에 옮길 때 체크

- 이 설계의 핵심은 **계층(파트너 → 고객사 → 프로젝트) + 토큰 3종 + 상태 계산 규칙**이에요. 화면은 예시 파일을 그대로 가져가서 데이터만 RPC 결과로 바꾸면 돼요.
- 프로젝트 쪽에 "단계 · 단계 목표일 · 업체 차례 요청 · 저희 차례 할 일 · 소식"만 있으면 어느 프로그램이든 같은 대시보드를 만들 수 있어요.

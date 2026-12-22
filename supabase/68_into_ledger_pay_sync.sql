-- 68: 입금을 학생에 '이름만' 연결할 수 있게 (pay_sync=false → 학생 결제에는 기록하지 않음)
--     지난 내역을 옮기거나 금액이 학생 결제 기록과 안 맞을 때 사용. 트리거 into_ledger_sync 가 pay_sync 를 따름.
alter table aim.into_ledger add column if not exists pay_sync boolean not null default true;
-- (into_ledger_sync 함수 본문은 66 과 같고, pay_sync=false 면 연결된 결제를 정리하고 새로 만들지 않음 — DB에 적용된 버전 참고)

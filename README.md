# GIS 기반 유지관리 이력시스템 (GIS-MHS)

제출용 v1.3. GitHub Pages에서 별도 접근 키 없이 실행됩니다. 공개 데모입니다.

## v1.4 · 이력 누적 수정
- 내장 원본은 유지하며 브라우저에 가져온 노션·유지관리·운행 기록을 새로고침해도 보존합니다.
- 운행기록(`data/drive-live.json`)과 고장·업무기록(`data/history-live.json`)을 별도 조회합니다. 각각 실패해도 기존 기록을 유지합니다.
- 고장·업무 데이터는 `{ "version": 1, "updatedAt": "ISO-8601", "records": [...] }` 형식입니다. `source`는 `maintenance` 또는 `notion`, `kind`는 `fault`, `work`, `inspect`, `note` 중 하나이며 `date`, `title`은 필수입니다. 가능하면 원본별로 일관된 `recordId`를 사용합니다. 실제 원본 자료 수집·내역서 변환은 별도 단계이며, 공개 승인된 자료만 원격 JSON에 추가하세요. 비공개 기록은 앱의 자료 가져오기(JSON/CSV)로 개인 브라우저에 저장할 수 있습니다.

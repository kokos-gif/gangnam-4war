# 자산·외부 자료 출처

2026-12-06 개발 저장소의 기록(커밋, 생성 스크립트, 개발 지시문)과 파일 메타데이터를 대조해 정리했다.
"기록 수준"은 근거가 얼마나 구체적인지를 뜻한다. 구매하거나 내려받은 외부 그림·음원을 썼다는 기록은 찾지 못했다.

## 외부 자료

| 자료 | 위치 | 출처 | 조건 |
|---|---|---|---|
| MapLibre GL JS 4.7.1 | `vendor/maplibre-gl/` | [maplibre-gl-js](https://github.com/maplibre/maplibre-gl-js) 배포 파일 | BSD 3-Clause. 파일 머리에 표기, [원문](https://github.com/maplibre/maplibre-gl-js/blob/v4.7.1/LICENSE.txt) |
| Pretendard | `fonts/PretendardVariable.woff2` | [Pretendard](https://github.com/orioncactus/pretendard) | SIL OFL 1.1, [원문](fonts/LICENSE.txt) |
| 온라인 지도 타일 | 실행 중 `tiles.openfreemap.org` | [OpenFreeMap](https://openfreemap.org/) | 지도 데이터 © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright) |
| 대체 지도 타일 | `map_tiles/` (16개), `map-style.json` | OpenFreeMap 타일을 `tools/fetch_map_tiles.js` 로 받아 저장 | 같음. 스타일의 `attribution` 으로 화면에 표기 |
| 물길 | `js/water.js` | OpenStreetMap `natural=water` 를 Overpass API 로 받아 `tools/gen_water.js` 로 생성 | © OpenStreetMap contributors, ODbL |
| 동 경계 | `gangnam_dong.js` | [southkorea/seoul-maps](https://github.com/southkorea/seoul-maps) `juso/2015/json/seoul_neighborhoods_geo_simple.json` 을 `tools/gen_dong.js` 로 강남 3구만 추림 | 저장소 Apache 2.0. 원자료는 서울시 행정구역 읍면동 위치정보(2015, JUSO) |
| 주소 검색·경로 | 실행 중 요청 | Nominatim, OSRM (`router.project-osrm.org`, `routing.openstreetmap.de`) | OpenStreetMap 데이터, ODbL. 파일로 저장하지 않음 |

## 이 게임을 위해 만든 소리

| 소리 | 위치 | 제작 방식 | 기록 수준 |
|---|---|---|---|
| UI·진행·알림 효과음 18개 | `audio/etc/` | ElevenLabs Sound Generation API | `tools/mksfx_ui.py` 에 파일마다 프롬프트·길이 |
| 공성 군중 소리 3개 | `audio/amb/crowd_bed_*`, `audio/etc/crowd_bed_far.mp3` | ElevenLabs Sound Generation API | `tools/mksfx_eleven.py` 에 프롬프트 |
| 시작 화면 BGM 2곡 | `audio/bgm/bgm_intro_*` | ElevenLabs Music API (`music_v1`) | `tools/mkbgm_intro.py` 에 프롬프트 |
| 던전 BGM 2곡 | `audio/bgm/dungeon/` | ElevenLabs Music API (`music_v1`) | `tools/mkbgm_dungeon.py` 에 프롬프트 |
| 병종 스킬 효과음 12개 | `audio/sfx/skill/` | 외부 서비스 없이 코드로 합성 | `tools/mksfx_skill_v2.py` 에 같은 이름의 합성 코드 |
| 들판·공성 BGM 6곡·전투 효과음 16개·군중 함성 1개 | `audio/bgm/bgm_{autumn_march,battle_clash,battle_march,rts_hybrid,rts_west,spring_calm}.mp3`, `audio/sfx/` 의 전투음 16개, `audio/amb/crowd_surge.mp3` | 2026-08-15 추가. 인코더 표식이 위 ElevenLabs 출력물과 같음 | 제작자 확인(2026-12-06). 프롬프트 기록 없음 |

ElevenLabs 출력물의 이용 조건은 생성 당시 계정의 ElevenLabs 약관을 따른다.

## 이 게임을 위해 만든 그림

| 그림 | 위치 | 제작 방식 | 기록 수준 |
|---|---|---|---|
| 병사·몹·NPC 동작 시트 264장 | `img/sheet/` | 캐릭터 그림 한 장을 ComfyUI 의 영상(i2v) 모델로 움직여 프레임을 뽑고 시트로 정리. 100여 장에 포토샵 보정 흔적 | 개발 지시문에 방식 명시. 파일별 생성 기록은 없음 |
| 조작법 카드·게이트 배경 등 UI 일부 | `img/ui/` 일부 | OpenAI 이미지 생성(Codex) | 개발 지시문에 프롬프트(개발 저장소에 보관) |
| 시작 화면 카드·명패·인물 | `img/ui/intro`, `button`, `dosa`, `general` | OpenAI 이미지 생성. 2026-08-24~25 추가 | 제작자 확인(2026-12-06). 파일별 생성 기록 없음 |
| 건물 49장 | `img/bld/` | OpenAI 이미지 생성. 2026-08-11 추가, 08-25 깃발 글자 교체 | 제작자 확인(2026-12-06). 파일별 생성 기록 없음 |
| 아이템 46장·아이콘 37장 | `img/item/`, `img/ui/icons` | OpenAI 이미지 생성. 2026-08-18~22 추가 | 제작자 확인(2026-12-06). 파일별 생성 기록 없음 |
| 진영 그림 29장 | `img/png/` | OpenAI 이미지 생성. 부모 프로젝트(서울판)에서 이어 옴 | 제작자 확인(2026-12-06). 파일별 생성 기록 없음 |
| 던전·황금상자·채집 10장 | `img/dungeon`, `img/goldbox`, `img/farming` | OpenAI 이미지 생성. 2026-08-20~26 추가. 던전 5장에 포토샵 보정 흔적 | 제작자 확인(2026-12-06). 파일별 생성 기록 없음 |

파일별 생성 기록이 없던 그림은 2026-12-06 제작자가 OpenAI 이미지 생성으로 만든 것임을 확인했다.

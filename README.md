# 🎲 편나누기

10명 안팎의 사람들을 **A팀 / B팀**으로 공정하게 나눠 주는 웹 앱 프로토타입입니다. 인원이 홀수면 한 명은 **심판**이 됩니다.

## 기능

- **방 만들기**: 방장이 방을 만들면 4자리 방 번호, QR코드, 초대 링크가 나옵니다.
- **입장**: QR을 찍거나 방 번호를 입력하고, 이름이나 닉네임을 넣으면 들어옵니다.
- **두근두근 추첨**: 3·2·1 카운트다운 → 한 명씩 뽑아 A팀·B팀 자리를 번갈아 채움 → 마지막 자리와 심판은 더 길게 뜸 들이기 → 색종이 축하.
  모든 휴대폰에서 같은 시각에 함께 진행됩니다. 효과음(🔊 버튼으로 끄기)과 진동(Android)도 있습니다.
- **나의 자리 카드**: 내 이름이 뽑히는 순간 내 팀이 크게 공개됩니다.
- **방장 도구**: 다시 섞기, 참가자 내보내기, 결과 초기화, 전체 초기화.

## 실행

Node.js 18 이상만 있으면 됩니다. 설치할 패키지는 없습니다.

```sh
npm start        # 또는 node server.js
```

- 이 PC: http://localhost:3000
- 휴대폰: **같은 Wi‑Fi**에 연결한 뒤 QR을 찍습니다. QR에는 PC의 내부망 주소(예: `http://192.168.0.6:3000`)가 들어갑니다.
- 휴대폰에서 접속이 안 되면 Windows 방화벽에서 Node.js를 허용해 주세요.
- 주소를 직접 정하려면 `HOST_IP=192.168.0.10 npm start`, 포트를 바꾸려면 `PORT=8080 npm start`.

## 구조

| 파일 | 역할 |
|---|---|
| `server.js` | 방·참가자·추첨 결과를 메모리에 보관하는 HTTP 서버 (외부 패키지 없음) |
| `public/index.html` | 휴대폰용 화면 한 장 (HTML·CSS·JS) |

## 프로토타입의 한계

- 방 정보는 서버 메모리에만 있어서 서버를 다시 켜면 사라집니다. 6시간 지난 방은 자동으로 지워집니다.
- QR 생성 라이브러리와 Pretendard 글꼴을 CDN에서 받아오므로 인터넷 연결이 필요합니다.
- 다른 네트워크(LTE 등)의 사람까지 받으려면 서버를 인터넷에 배포해야 합니다.

## 크레딧

- 디자인: cap89 스타일
- 인터랙션 부품: [Lucian UX/UI Prompt](https://lucianlabs.dev/uxui-prompt/) — MIT License © 2026 Seokwoooo
  - [#026](https://lucianlabs.dev/uxui-prompt/#026) 인증번호 입력 → 방 번호 입력
  - [#008](https://lucianlabs.dev/uxui-prompt/#008) 복사 버튼 → 초대 링크 복사
  - [#245](https://lucianlabs.dev/uxui-prompt/#245) 스크램블 해독 → 추첨 제목, 내 팀 공개
  - [#093](https://lucianlabs.dev/uxui-prompt/#093) 축하 색종이 → 추첨 완료 축하
- QR: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT)

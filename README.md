# AI Office · AI 사무실

**Claude, GPT, Gemini에게 일을 나눠 맡기고, 진행 상황을 픽셀 사무실에서 확인하세요.**

AI Office는 macOS와 Windows에서 실행되는 Electron 데스크톱 앱입니다. 직원 한 명이 하나의 AI CLI 세션을 맡습니다. 개발자가 로그인 오류를 살펴보는 동안 테스터에게 결제 테스트를 맡기고, 실행 허가를 기다리는 직원이 보이면 클릭해서 명령을 확인할 수 있습니다.

![Claude 개발자 김대리의 로그인 오류 수정 보고와 업무 대화 오른쪽의 CLI로 이어가기 버튼](docs/images/office.png)

> 스크린샷은 모두 데모 화면입니다. 저장소를 내려받고 [renderer/index.html](renderer/index.html)을 브라우저에서 열면 로그인이나 AI 호출 없이 업무 지시와 회의를 체험할 수 있습니다. 데모의 답변과 실행 결과는 미리 작성된 예시입니다.

## 사무실에서 할 수 있는 일

- **팀 구성** — 최대 16명까지 이름, 역할, 업무 방식, 작업 폴더와 권한을 지정합니다. 같은 AI를 개발자와 리뷰어로 각각 채용해도 대화는 따로 이어집니다.
- **업무 지시** — 직원마다 읽은 파일, 실행하려는 명령, 답변을 업무 대화에서 확인합니다. 일하는 직원에게 추가로 보낸 지시는 순서대로 처리됩니다.
- **터미널 연동** — 다른 터미널에서 작업 중인 Claude Code와 Codex 세션도 사무실에 나타납니다. 작업이 끝난 세션을 직원으로 채용해 대화를 이어갈 수 있습니다.
- **사무실 꾸미기** — 회사 이름을 정하고 낮과 밤을 실제 시각에 맞추거나 고정할 수 있습니다. 쉬는 직원들은 휴게실에서 잡담을 나눕니다.

### 여러 AI와 회의하기

**회의 소집**에서 안건을 적고 업무 중이 아닌 직원 2~6명을 고릅니다. 한 명씩 앞사람의 발언을 읽고 답합니다. 회의는 각 직원의 업무 대화와 분리된 읽기 전용 세션에서 진행됩니다.

![Claude, GPT, Gemini 직원 세 명이 회의실에 모여 로그인 화면 개편 순서를 논의하는 모습](docs/images/meeting.png)

회의가 끝나면 첫 번째 참석자가 **결론**, **의견이 갈린 점**, **다음 할 일**을 회의록으로 정리합니다. **○○에게 맡기기**를 누르면 회의록이 해당 직원의 업무 지시 초안에 들어갑니다. 내용을 검토하고 **지시**를 눌러 보내세요.

## 다운로드 및 설치

[최신 릴리스](https://github.com/welcome2c/ai-office/releases/latest)에서 컴퓨터에 맞는 파일 **하나**를 받으세요. 설치 파일에는 앱 실행 환경이 포함되어 있어 Node.js를 별도로 설치할 필요가 없습니다. 실제 업무에는 사용할 AI의 CLI와 계정이 필요합니다.

| 컴퓨터 | 다운로드 | 선택 기준 |
| --- | --- | --- |
| Mac · Apple Silicon | [DMG 다운로드](https://github.com/welcome2c/ai-office/releases/latest/download/AI-Office-mac-arm64.dmg) | M1, M2, M3 등 Apple 칩 |
| Mac · Intel | [DMG 다운로드](https://github.com/welcome2c/ai-office/releases/latest/download/AI-Office-mac-x64.dmg) | Intel 프로세서 |
| Windows · x64 | [설치형 EXE 다운로드](https://github.com/welcome2c/ai-office/releases/latest/download/AI-Office-Windows-x64-Setup.exe) | 일반적인 Intel·AMD 64비트 PC |
| Windows · x64 | [포터블 EXE 다운로드](https://github.com/welcome2c/ai-office/releases/latest/download/AI-Office-Windows-x64-Portable.exe) | 설치 과정 없이 실행하려는 경우 |

**macOS** — Apple 메뉴 → **이 Mac에 관하여**에서 칩을 확인하세요. DMG를 열고 **AI Office**를 **응용 프로그램** 폴더로 드래그한 뒤, 응용 프로그램에서 실행합니다.

**Windows** — 설치형은 다운로드한 Setup.exe를 실행해 설치 위치를 고르고, 설치가 끝나면 시작 메뉴에서 **AI Office**를 엽니다. 포터블은 원하는 폴더에 Portable.exe를 저장하고 직접 실행합니다. 포터블도 대화와 설정은 사용자 앱 데이터 폴더에 저장합니다.

> 이 빌드는 Apple 공증 및 Windows 배포용 코드 서명을 받지 않아 운영체제가 경고를 표시하거나 실행을 차단할 수 있습니다. 다운로드 출처와 릴리스의 SHA-256 체크섬을 확인하세요. 보안 설정을 해제하지 않고 아래의 소스 실행 방법을 이용할 수도 있습니다.

## 첫 실행

### 1. 계정 연결

상단 **계정**에서 사용할 AI의 **명령 복사**를 누르고 **터미널 열기**로 설치 명령을 실행하세요. 설치 후 **계정 → 다시 확인 → 로그인**에서 인증을 마치세요. Codex 설치 명령에 필요한 npm은 Node.js에 포함되어 있습니다. 이미 설치했다면 **다시 확인**을 눌러 연결 상태를 확인합니다. 웹 채팅에서 나눈 대화는 가져오지 않습니다.

| 직원 | 필요한 CLI | macOS 설치 | Windows 설치(PowerShell) |
| --- | --- | --- | --- |
| Claude | Claude Code | `curl -fsSL https://claude.ai/install.sh \| bash` | `irm https://claude.ai/install.ps1 \| iex` |
| GPT | Codex CLI | `npm install -g @openai/codex` | `npm install -g @openai/codex` |
| Gemini | Antigravity CLI | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` | `irm https://antigravity.google/cli/install.ps1 \| iex` |

### 2. 첫 업무 맡기기

**직원 채용**에서 AI와 역할을 고르고 신뢰하는 프로젝트 폴더를 지정합니다. 처음에는 기본값인 **읽기 전용**으로 두고, 업무 대화에 아래처럼 입력해 보세요.

> 이 프로젝트에서 로그인 요청을 보내는 코드를 찾아줘. 버튼을 연속으로 누르면 요청이 두 번 전송될 수 있는지 파일명과 근거를 알려줘.

`Enter`로 전송하고 `Shift+Enter`로 줄을 바꿉니다. 권한을 변경하려면 직원의 **인사카드**를 엽니다.

### 3. 같은 대화를 CLI에서 이어가기

1. 첫 업무가 끝나고 세션이 저장되면 **업무 대화** 오른쪽에 있는 **CLI로 이어가기**를 누르세요. 해당 직원의 대화가 연결된 CLI에서 열립니다. CLI에서 요청하는 승인은 그 화면에서 처리합니다.
2. 다른 직원을 선택하거나 패널을 닫아도 CLI는 계속 실행됩니다. 같은 직원을 다시 선택하면 실행 중인 CLI로 돌아갑니다.
3. 작업이 끝나면 CLI를 직접 종료하거나 **CLI 종료 후 업무 대화로**를 누르세요. 실행 중인 명령이 중단될 수 있으니 먼저 진행 상태를 확인하세요. 업무 대화로 돌아오면 작성 중이던 초안이 복원됩니다.

Claude와 GPT는 CLI에서 주고받은 메시지도 업무 대화에 표시합니다. Gemini는 같은 세션을 이어갈 수 있지만 CLI에서 주고받은 내용은 업무 대화에 표시되지 않습니다.

### 다른 터미널 사용하기

- **상단 터미널**은 일반 셸입니다. CLI 설치나 프로젝트 명령 실행에 사용할 수 있습니다.
- **바깥 터미널**에서 진행하던 일은 작업을 마치고 해당 CLI를 종료한 뒤 사무실에서 폴더 이름을 선택하고 **우리 직원으로 채용**을 누르세요.

## 사용량과 권한

| 동작 | 앱에서 요청하는 AI 호출 수 |
| --- | --- |
| 업무 지시 한 건 | 1회 |
| 회의 | 참석자 수 × 발언 횟수 + 회의록 1회. 3명이 두 바퀴 돌면 총 7회 |
| 기본 잡담 | 0회 |
| 설정에서 켠 ‘쉴 때 진짜로 토론하기’ | 토론당 4회. 기본값은 꺼짐 |

실제 사용량과 비용은 CLI의 인증 방식과 작업 내용에 따라 달라집니다. 셸에 `ANTHROPIC_API_KEY` 같은 키가 설정돼 있으면 구독 대신 API 요금이 발생할 수 있습니다. **계정**에서 연결 방식을 확인하세요.

- Claude와 GPT는 권한 밖의 작업에 대해 업무 대화에서 허용 여부를 묻습니다. **계속 허용**은 해당 업무가 끝날 때까지만 적용됩니다. Gemini와 회의는 추가 승인 없이 권한 밖의 작업을 건너뜁니다.
- Claude Code는 작업 폴더의 훅이나 MCP 서버 설정을 별도 확인 없이 실행할 수 있습니다. 신뢰하는 저장소만 지정하세요.
- 여러 직원이 같은 파일을 동시에 수정하면 변경 사항이 덮어써질 수 있습니다. 병렬로 수정할 때는 `git worktree`로 작업 폴더를 분리하세요.

## 대화 기록과 개인정보

직원 정보, 업무 대화와 회의록은 이 컴퓨터의 Electron 앱 데이터 폴더에 있는 `office.json`에 저장됩니다. 직원별 최근 메시지 200개와 최근 회의 20건을 보관합니다.

Claude와 GPT에서 가져온 터미널 대화도 이 파일에 저장됩니다. 여러 AI가 참여하는 회의에서는 앞선 발언이 다음 참석자의 CLI에도 전달되므로 민감한 내용을 넣지 마세요.

기본 설정에서는 `~/.claude/projects`와 `~/.codex/sessions`의 기록을 읽어 최근 12분 안에 활동한 세션을 표시합니다. **설정 → 바깥 터미널 세션 보여 주기**에서 끌 수 있습니다. CLI의 기록 형식이 바뀌면 세션 감지나 대화 가져오기가 제한될 수 있습니다.

## 개발과 빌드

소스에서 실행하려면 Node.js 22.12 이상을 준비하고 저장소 루트에서 실행합니다.

```sh
git clone https://github.com/welcome2c/ai-office.git
cd ai-office
npm ci
npm start
```

| 명령 | 결과 |
| --- | --- |
| `npm test` | Node.js 테스트 실행 |
| `npm run dist:mac` | macOS에서 `dist/`에 DMG 생성 |
| `npm run dist:win` | Windows에서 `dist/`에 설치형 및 포터블 EXE 생성 |

GitHub Actions의 `build` 워크플로는 수동으로 실행하거나 `v`로 시작하는 태그를 푸시하면 동작합니다. 테스트를 통과한 빌드는 Actions 아티팩트에서 내려받을 수 있습니다. 서명되지 않은 파일은 실행 시 운영체제에서 보안 경고를 표시할 수 있습니다.

<details>
<summary>프로젝트 구조</summary>

| 파일 | 하는 일 |
| --- | --- |
| `electron/providers.js` | CLI별 실행 인자와 출력 해석. 새 AI를 붙일 때 여기에 추가 |
| `electron/crew.js` | 직원, 업무 대기열, 회의, 저장 |
| `electron/watcher.js` | 바깥 터미널 세션 찾기 |
| `electron/history.js` | 터미널에서 나눈 대화를 업무 대화로 가져오기 |
| `electron/terminals.js` | 내장 터미널 |
| `renderer/sprites.js` | 캐릭터와 가구 그림 |
| `renderer/office.js` | 길찾기, 쉬는 행동, 잡담 대본 |
| `renderer/app.js` | 화면과 조작 |

</details>

캐릭터와 가구는 코드로 직접 그렸습니다. 픽셀 글꼴은 [Galmuri](renderer/vendor/Galmuri-OFL.md)를 사용합니다(SIL OFL 1.1).

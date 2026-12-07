/* REVEALD i18n: EN · 한국어 · 日本語 · 繁體中文 (HK).
   - Static copy: translated by its English source (i18n-static.js), so the HTML stays the single EN source.
   - Dynamic copy: T(key, vars) from the table below; {vars} carry numbers, dates, hashes and addresses
     unchanged, so facts and the score never differ between languages.
   - Elements marked data-dyn are written by app/scenes/docs code; data-noi18n is never touched. */
(function () {
  "use strict";
  const LANGS = ["en", "ko", "ja", "hk"];
  const IDX = { en: 0, ko: 1, ja: 2, hk: 3 };
  const HTML_LANG = { en: "en", ko: "ko", ja: "ja", hk: "zh-Hant-HK" };
  const SHORT = { en: "EN", ko: "한국어", ja: "日本語", hk: "繁體中文" };

  function pick() {
    try {
      const q = new URLSearchParams(location.search).get("lang");
      if (q && IDX[q] != null) return q;
    } catch (e) {}
    try {
      const s = localStorage.getItem("reveald-lang");
      if (s && IDX[s] != null) return s;
    } catch (e) {}
    return "en";
  }
  let lang = pick();
  document.documentElement.lang = HTML_LANG[lang];

  /* key: [en, ko, ja, hk] */
  const D = {
    /* words */
    "w.block": ["block", "블록", "ブロック", "區塊"],
    "w.notDated": ["Not dated", "날짜 없음", "日付なし", "未有日期"],
    "w.onEthereum": ["on Ethereum", "(Ethereum)", "(Ethereum)", "（Ethereum）"],
    "w.snapshot": ["snapshot", "스냅샷", "スナップショット", "快照"],
    "w.atScan": ["at scan time", "스캔 시점", "スキャン時点", "掃描時"],
    "w.sent": ["sent", "전송", "送信", "已發送"],
    "w.notReached": ["not reached", "응답 없음", "応答なし", "未能連接"],
    "w.notChecked": ["Not checked in this version", "이 버전에서는 확인하지 않음", "このバージョンでは未確認", "此版本未檢查"],

    /* fact labels */
    "f.status": ["status", "상태", "状態", "狀態"],
    "f.chainsChecked": ["chains checked", "확인한 체인", "確認したチェーン", "已檢查的鏈"],
    "f.verification": ["verification", "검증", "検証", "驗證"],
    "f.trustRule": ["trust rule", "신뢰 규칙", "信頼ルール", "信任規則"],
    "f.score": ["score", "점수", "スコア", "分數"],
    "f.since": ["key public since", "키 공개 시점", "公開鍵の公開日", "公鑰公開自"],
    "f.days": ["days exposed", "노출 일수", "露出日数", "暴露日數"],
    "f.value": ["value behind the key", "키에 걸린 가치", "鍵の背後にある価値", "此鑰背後的價值"],
    "f.sigOn": ["signatures found on", "서명이 발견된 곳", "署名が見つかったチェーン", "發現簽名的鏈"],
    "f.controls": ["controls contracts", "컨트랙트 제어", "コントラクト管理", "控制合約"],
    "f.means": ["what it means", "의미", "意味", "代表甚麼"],
    "f.riskSits": ["where the risk sits", "위험이 있는 곳", "リスクの所在", "風險所在"],

    /* idle model */
    "stage.metaIdle": ["paste an address or click Try a sample", "주소를 붙여넣거나 샘플 실행을 누르세요", "アドレスを貼り付けるか、サンプルを試すを押してください", "貼上地址，或按「試用樣本」"],
    "idle.status": ["Bench masked. Paste an EVM address above or click Try a sample to watch public-key recovery run.", "벤치가 가려져 있습니다. 위에 EVM 주소를 붙여넣거나 샘플 실행을 눌러 공개키 복원 과정을 보세요.", "ベンチはマスク中です。上に EVM アドレスを貼り付けるか、サンプルを試すを押すと公開鍵の復元が実行されます。", "檢測台已遮蔽。請在上方貼上 EVM 地址，或按「試用樣本」觀看公鑰還原過程。"],
    "idle.chains": ["Ethereum, Robinhood Chain, Elysium (key recovery) · Arbitrum One, Base, OP Mainnet, Polygon (nonce reach)", "Ethereum, Robinhood Chain, Elysium (키 복원) · Arbitrum One, Base, OP Mainnet, Polygon (nonce 도달 범위)", "Ethereum、Robinhood Chain、Elysium（鍵の復元）· Arbitrum One、Base、OP Mainnet、Polygon（nonce による到達範囲）", "Ethereum、Robinhood Chain、Elysium（還原公鑰）· Arbitrum One、Base、OP Mainnet、Polygon（nonce 覆蓋範圍）"],
    "idle.verification": ["Rebuilds the 64-byte secp256k1 key and verifies its keccak-256 last 40 hex match the address.", "64바이트 secp256k1 키를 재구성하고, 그 keccak-256 마지막 40자리 hex가 주소와 일치하는지 검증합니다.", "64 バイトの secp256k1 公開鍵を再構築し、その keccak-256 の末尾 40 桁の hex がアドレスと一致するか検証します。", "重建 64 字節的 secp256k1 公鑰，並核對其 keccak-256 最後 40 位 hex 是否與地址吻合。"],
    "idle.trust": ["Paste only. No wallet connection, no signatures, nothing stored.", "붙여넣기만 합니다. 지갑 연결 없음, 서명 없음, 저장 없음.", "貼り付けるだけ。ウォレット接続なし、署名なし、保存なし。", "只需貼上地址。不連接錢包、不簽名、不儲存任何資料。"],
    "idle.score": ["0–100 · computed only from printed facts", "0–100 · 표시된 사실만으로 계산", "0–100 · 表示された事実だけから計算", "0–100 · 只根據列出的事實計算"],

    /* exposed model */
    "since.atLeast": ["At least since", "최소한", "少なくとも", "最遲自"],
    "since.none": ["Not dated in this version", "이 버전에서는 날짜를 확인하지 않음", "このバージョンでは日付を特定していません", "此版本未有日期"],
    "ex.statusMatch": ["Exposed. Public key rebuilt and checked against the address.", "노출됨. 공개키를 재구성해 주소와 대조했습니다.", "露出済み。公開鍵を再構築し、アドレスと照合しました。", "已暴露。公鑰已重建，並已與地址核對。"],
    "ex.statusMismatch": ["The rebuilt key does not produce this address. Nothing is claimed.", "재구성한 키로는 이 주소가 나오지 않습니다. 아무것도 주장하지 않습니다.", "再構築した鍵からはこのアドレスになりません。何も主張しません。", "重建的公鑰得不出這個地址。不作任何結論。"],
    "ex.statusElsewhere": ["Exposed on {chains}. A signature exists; this version could not rebuild the key from it.", "{chains}에서 노출됨. 서명은 있지만 이 버전에서는 그 서명으로 키를 재구성하지 못했습니다.", "{chains} で露出済み。署名は存在しますが、このバージョンではそこから鍵を再構築できませんでした。", "在 {chains} 上已暴露。簽名存在，但此版本未能從中重建公鑰。"],
    "ex.sigOn": ["{n} of {of} chains checked", "확인한 {of}개 체인 중 {n}개", "確認した {of} チェーン中 {n}", "已檢查 {of} 條鏈中的 {n} 條"],

    /* log */
    "log.tx": ["This address signed a transaction in block {block} on {date}. The signature is stored on-chain with it.", "이 주소는 {date}에 블록 {block}에서 트랜잭션에 서명했습니다. 서명은 트랜잭션과 함께 온체인에 저장되어 있습니다.", "このアドレスは {date} にブロック {block} でトランザクションに署名しました。署名はトランザクションとともにオンチェーンに保存されています。", "這個地址在 {date} 於區塊 {block} 簽署了一筆交易。簽名與交易一同儲存在鏈上。"],
    "log.kKey": ["key", "키", "鍵", "公鑰"],
    "log.key": ["From that signature’s r, s and v values, the public key was rebuilt: 64 bytes, shown above.", "그 서명의 r, s, v 값으로 공개키를 재구성했습니다. 위에 표시된 64바이트입니다.", "その署名の r、s、v の値から公開鍵を再構築しました。上に表示した 64 バイトです。", "根據該簽名的 r、s、v 數值重建了公鑰：即上方顯示的 64 字節。"],
    "log.keccakMatch": ["The keccak-256 hash of that key ends in the same 40 characters as {addr}. The key is the right one.", "그 키의 keccak-256 해시는 {addr}와 같은 40자로 끝납니다. 올바른 키입니다.", "その鍵の keccak-256 ハッシュは {addr} と同じ 40 文字で終わります。正しい鍵です。", "該公鑰的 keccak-256 雜湊結尾 40 個字元與 {addr} 相同。這正是那把公鑰。"],
    "log.keccakMiss": ["The keccak-256 hash of that key does not end in {addr}. Nothing is claimed.", "그 키의 keccak-256 해시는 {addr}로 끝나지 않습니다. 아무것도 주장하지 않습니다.", "その鍵の keccak-256 ハッシュは {addr} で終わりません。何も主張しません。", "該公鑰的 keccak-256 雜湊結尾與 {addr} 不同。不作任何結論。"],
    "log.kChains": ["chains", "체인", "チェーン", "鏈"],
    "log.chains1": ["The address has sent transactions on {n} of {of} chains checked, so the same key is public on that chain.", "이 주소는 확인한 {of}개 체인 중 {n}개에서 트랜잭션을 보냈으므로, 그 체인에서 같은 키가 공개되어 있습니다.", "このアドレスは確認した {of} チェーン中 {n} でトランザクションを送信しているため、そのチェーンで同じ鍵が公開されています。", "這個地址在已檢查的 {of} 條鏈中的 {n} 條發送過交易，因此同一把公鑰在該鏈上已公開。"],
    "log.chainsN": ["The address has sent transactions on {n} of {of} chains checked, so the same key is public on each of them.", "이 주소는 확인한 {of}개 체인 중 {n}개에서 트랜잭션을 보냈으므로, 각 체인에서 같은 키가 공개되어 있습니다.", "このアドレスは確認した {of} チェーン中 {n} でトランザクションを送信しているため、それぞれで同じ鍵が公開されています。", "這個地址在已檢查的 {of} 條鏈中的 {n} 條發送過交易，因此同一把公鑰在每條鏈上都已公開。"],
    "log.kScore": ["score", "점수", "スコア", "分數"],
    "log.score": ["Score {total}: 40 for a public key, {v} for {eth} ETH behind it, {d} for {days} exposure, {c} for reach. No computer today can derive the private key from a public one.", "점수 {total}: 공개키 40, 그 뒤의 {eth} ETH에 {v}, {days} 노출에 {d}, 도달 범위에 {c}. 오늘날 어떤 컴퓨터도 공개키로 개인키를 알아낼 수 없습니다.", "スコア {total}：公開鍵で 40、背後の {eth} ETH で {v}、{days}の露出で {d}、到達範囲で {c}。現在のどのコンピュータも公開鍵から秘密鍵を導けません。", "分數 {total}：公鑰 40 分，背後 {eth} ETH 得 {v} 分，{days}暴露得 {d} 分，覆蓋範圍得 {c} 分。今天沒有任何電腦能從公鑰推算出私鑰。"],
    "log.undated": ["an undated", "날짜 미상의", "日付不明の", "未有日期的"],
    "log.daysOf": ["{n} days of", "{n}일간의", "{n} 日間", "{n} 日"],
    "log.nonceElsewhere": ["This address has sent transactions on {chains}, so its key is public there.", "이 주소는 {chains}에서 트랜잭션을 보냈으므로 그곳에서 키가 공개되어 있습니다.", "このアドレスは {chains} でトランザクションを送信しているため、そこで鍵が公開されています。", "這個地址在 {chains} 發送過交易，因此其公鑰在那裏已公開。"],
    "log.keyElsewhere": ["This version rebuilds keys from supported outgoing transaction types on Ethereum, Robinhood Chain and Elysium.", "이 버전은 Ethereum, Robinhood Chain, Elysium에서 지원되는 송신 트랜잭션 유형으로만 키를 재구성합니다.", "このバージョンは Ethereum、Robinhood Chain、Elysium の対応する送信トランザクションから鍵を再構築します。", "此版本只會從 Ethereum、Robinhood Chain 及 Elysium 上支援的發出交易類型重建公鑰。"],
    "log.scoreElsewhere": ["Score {total}: 40 for a public key, {v} for value on Ethereum, {d} for time, {c} for reach.", "점수 {total}: 공개키 40, Ethereum 가치 {v}, 시간 {d}, 도달 범위 {c}.", "スコア {total}：公開鍵で 40、Ethereum 上の価値で {v}、期間で {d}、到達範囲で {c}。", "分數 {total}：公鑰 40 分，Ethereum 上的價值 {v} 分，時間 {d} 分，覆蓋範圍 {c} 分。"],
    "log.kReading": ["reading", "읽는 중", "読み取り中", "讀取中"],
    "log.kNext": ["next", "다음", "次に", "下一步"],
    "log.empty": ["Paste an EVM address or click Try a sample to see each step of the proof.", "EVM 주소를 붙여넣거나 샘플 실행을 눌러 증명의 각 단계를 확인하세요.", "EVM アドレスを貼り付けるか、サンプルを試すを押すと証明の各ステップが表示されます。", "貼上 EVM 地址或按「試用樣本」，即可逐步查看證明過程。"],

    /* clean / contract / reading */
    "cl.status": ["No signature found on the {n} chains checked.", "확인한 {n}개 체인에서 서명을 찾지 못했습니다.", "確認した {n} チェーンで署名は見つかりませんでした。", "在已檢查的 {n} 條鏈上未發現簽名。"],
    "cl.means": ["Nothing to reveal. Not proof of safety: a signed message, permit or login elsewhere leaves no transaction to find.", "드러낼 것이 없습니다. 안전하다는 증거는 아닙니다. 다른 곳에서 서명한 메시지, permit, 로그인은 찾을 수 있는 트랜잭션을 남기지 않습니다.", "明らかにするものはありません。安全の証明ではありません。他所で署名したメッセージ、permit、ログインは見つけられるトランザクションを残しません。", "沒有可揭示的內容。這並不代表安全：在別處簽署的訊息、permit 或登入不會留下可查的交易。"],
    "cl.log1": ["No transaction was sent from this address on the {n} chains checked.", "확인한 {n}개 체인에서 이 주소가 보낸 트랜잭션은 없습니다.", "確認した {n} チェーンで、このアドレスから送信されたトランザクションはありません。", "在已檢查的 {n} 條鏈上，這個地址沒有發出過交易。"],
    "cl.log2": ["Nothing to reveal. A signature made outside a transaction could still have published the key; this scan cannot see those.", "드러낼 것이 없습니다. 트랜잭션 밖에서 한 서명으로 키가 공개되었을 수는 있으며, 이 스캔은 그것을 볼 수 없습니다.", "明らかにするものはありません。トランザクション外の署名で鍵が公開されている可能性はあり、このスキャンではそれを確認できません。", "沒有可揭示的內容。交易以外的簽名仍可能已公開公鑰，這次掃描看不到這些。"],
    "ct.statusOn": ["This is a contract on {where}. It has no private key of its own.", "{where}의 컨트랙트입니다. 자체 개인키가 없습니다.", "{where} 上のコントラクトです。独自の秘密鍵を持ちません。", "這是 {where} 上的合約，本身沒有私鑰。"],
    "ct.status": ["This is a contract. It has no private key of its own.", "컨트랙트입니다. 자체 개인키가 없습니다.", "コントラクトです。独自の秘密鍵を持ちません。", "這是合約，本身沒有私鑰。"],
    "ct.risk": ["With whoever can change it: an owner, an admin, or the signers of a multisig.", "그것을 변경할 수 있는 사람에게 있습니다. 소유자, 관리자, 또는 멀티시그 서명자입니다.", "それを変更できる者にあります。オーナー、管理者、またはマルチシグの署名者です。", "在於能修改它的人：擁有者、管理員或多簽的簽署人。"],
    "ct.score": ["Not scored here. Contracts are scored by their controllers on the contracts board.", "여기서는 점수를 매기지 않습니다. 컨트랙트는 컨트랙트 보드에서 제어자 기준으로 점수를 매깁니다.", "ここでは採点しません。コントラクトはコントラクトボードで管理者ごとに採点します。", "此處不計分。合約會在合約榜上按其控制者計分。"],
    "ct.log1On": ["There is contract code at this address on {where}, so no single key signs for it.", "{where}에서 이 주소에 컨트랙트 코드가 있으므로, 이를 대신 서명하는 단일 키는 없습니다.", "{where} 上のこのアドレスにはコントラクトコードがあるため、単一の鍵が代わりに署名することはありません。", "這個地址在 {where} 上有合約程式碼，所以沒有單一公鑰替它簽名。"],
    "ct.log1": ["There is contract code at this address, so no single key signs for it.", "이 주소에 컨트랙트 코드가 있으므로, 이를 대신 서명하는 단일 키는 없습니다.", "このアドレスにはコントラクトコードがあるため、単一の鍵が代わりに署名することはありません。", "這個地址有合約程式碼，所以沒有單一公鑰替它簽名。"],
    "ct.log2": ["Its exposure belongs to the keys that can change it. See Exposure boards below.", "그 노출은 이를 변경할 수 있는 키에 속합니다. 아래 노출 보드를 보세요.", "その露出は、それを変更できる鍵に属します。下の露出ボードをご覧ください。", "它的暴露屬於能修改它的公鑰。請看下方的暴露榜。"],
    "rd.status": ["Reading public chain data…", "공개 체인 데이터를 읽는 중…", "公開チェーンデータを読み取り中…", "正在讀取公開鏈上資料…"],
    "rd.since": ["Waiting for the first outgoing transaction", "첫 송신 트랜잭션 확인 대기 중", "最初の送信トランザクションを待っています", "等待第一筆發出交易"],
    "rd.wait": ["Waiting", "대기 중", "待機中", "等待中"],
    "rd.value": ["Reading Ethereum balance", "Ethereum 잔액을 읽는 중", "Ethereum 残高を読み取り中", "正在讀取 Ethereum 餘額"],
    "rd.sig": ["Checking 7 public EVM chains", "공개 EVM 체인 7개 확인 중", "7 つの公開 EVM チェーンを確認中", "正在檢查 7 條公開 EVM 鏈"],
    "rd.log": ["Reading public chain data for {addr}…", "{addr}의 공개 체인 데이터를 읽는 중…", "{addr} の公開チェーンデータを読み取り中…", "正在讀取 {addr} 的公開鏈上資料…"],

    /* status / errors */
    "st.ready": ["Bench ready. Paste an EVM address or click Try a sample.", "벤치 준비 완료. EVM 주소를 붙여넣거나 샘플 실행을 누르세요.", "ベンチ準備完了。EVM アドレスを貼り付けるか、サンプルを試すを押してください。", "檢測台已就緒。請貼上 EVM 地址或按「試用樣本」。"],
    "st.reading7": ["Reading 7 public EVM chains…", "공개 EVM 체인 7개를 읽는 중…", "7 つの公開 EVM チェーンを読み取り中…", "正在讀取 7 條公開 EVM 鏈…"],
    "st.browserReading": ["Reading public chains directly from browser…", "브라우저에서 공개 체인을 직접 읽는 중…", "ブラウザから公開チェーンを直接読み取り中…", "正在由瀏覽器直接讀取公開鏈…"],
    "st.doneExposed": ["Done. Every value below comes from public chain data, read just now.", "완료. 아래의 모든 값은 방금 읽은 공개 체인 데이터입니다.", "完了。以下の値はすべて、たった今読み取った公開チェーンデータです。", "完成。下方每個數值都來自剛剛讀取的公開鏈上資料。"],
    "st.done": ["Done.", "완료.", "完了。", "完成。"],
    "st.sample": ["SIMULATION · real Ethereum address ({date} snapshot). Key rebuilt in your browser right now.", "시뮬레이션 · 실제 Ethereum 주소 ({date} 스냅샷). 키는 지금 브라우저에서 재구성됩니다.", "シミュレーション · 実在の Ethereum アドレス（{date} のスナップショット）。鍵は今このブラウザで再構築しています。", "模擬 · 真實的 Ethereum 地址（{date} 快照）。公鑰此刻在你的瀏覽器中重建。"],
    "st.selfTest": ["This browser could not run the key check correctly, so nothing is shown.", "이 브라우저에서는 키 검사를 올바르게 실행할 수 없어 아무것도 표시하지 않습니다.", "このブラウザでは鍵の検査を正しく実行できないため、何も表示しません。", "這個瀏覽器未能正確執行公鑰檢查，因此不顯示任何結果。"],
    "st.sampleFail": ["The sample key could not be rebuilt in this browser.", "이 브라우저에서는 샘플 키를 재구성할 수 없습니다.", "このブラウザではサンプルの鍵を再構築できません。", "這個瀏覽器未能重建樣本公鑰。"],
    "err.reach": ["Couldn’t reach {chain}. Nothing was concluded. Try again in a moment.", "{chain}에 연결하지 못했습니다. 아무 결론도 내리지 않았습니다. 잠시 후 다시 시도하세요.", "{chain} に接続できませんでした。何も結論づけていません。少し待ってから再試行してください。", "未能連接 {chain}。沒有作出任何結論。請稍後再試。"],
    "err.timeout": ["A chain didn’t answer in time. Nothing was concluded. Try again.", "체인이 제시간에 응답하지 않았습니다. 아무 결론도 내리지 않았습니다. 다시 시도하세요.", "チェーンが時間内に応答しませんでした。何も結論づけていません。再試行してください。", "有鏈未有及時回應。沒有作出任何結論。請再試。"],
    "err.scan": ["Scan could not be completed right now. Nothing was concluded. Try again.", "지금은 스캔을 완료할 수 없습니다. 아무 결론도 내리지 않았습니다. 다시 시도하세요.", "現在スキャンを完了できません。何も結論づけていません。再試行してください。", "暫時未能完成掃描。沒有作出任何結論。請再試。"],
    "err.notAddr": ["That isn’t an EVM address. It should be 0x followed by 40 characters, 0–9 and a–f.", "EVM 주소가 아닙니다. 0x 뒤에 0–9, a–f로 된 40자가 와야 합니다.", "EVM アドレスではありません。0x のあとに 0–9 と a–f からなる 40 文字が続く形式です。", "這不是 EVM 地址。格式應為 0x 加 40 個字元（0–9 及 a–f）。"],
    "err.empty": ["Paste an address first.", "먼저 주소를 붙여넣으세요.", "先にアドレスを貼り付けてください。", "請先貼上地址。"],

    /* stage / verdict / tags */
    "stage.idle": ["bench ready · masked", "벤치 준비 · 마스킹됨", "ベンチ準備完了 · マスク中", "檢測台就緒 · 已遮蔽"],
    "stage.reading": ["reading public chains", "공개 체인 읽는 중", "公開チェーンを読み取り中", "正在讀取公開鏈"],
    "stage.contract": ["contract · no private key of its own", "컨트랙트 · 자체 개인키 없음", "コントラクト · 独自の秘密鍵なし", "合約 · 本身沒有私鑰"],
    "stage.clean": ["no signature found · nothing to reveal", "서명 없음 · 드러낼 것 없음", "署名なし · 明らかにするものなし", "未發現簽名 · 沒有可揭示的內容"],
    "stage.notDrawn": ["signature found · key not drawn", "서명 발견 · 키는 그리지 않음", "署名あり · 鍵は描画せず", "發現簽名 · 未繪出公鑰"],
    "stage.sig": ["signature · r‖s", "서명 · r‖s", "署名 · r‖s", "簽名 · r‖s"],
    "stage.rebuild": ["public key · rebuilding from signature", "공개키 · 서명에서 재구성 중", "公開鍵 · 署名から再構築中", "公鑰 · 正從簽名重建"],
    "stage.fold": ["public key · folding keccak-256", "공개키 · keccak-256 계산 중", "公開鍵 · keccak-256 を計算中", "公鑰 · 計算 keccak-256 中"],
    "stage.done": ["public key · rebuilt & verified", "공개키 · 재구성 및 검증 완료", "公開鍵 · 再構築・検証済み", "公鑰 · 已重建並驗證"],
    "v.idle": ["Bench is empty and masked. Paste an address or click Try a sample.", "벤치는 비어 있고 가려져 있습니다. 주소를 붙여넣거나 샘플 실행을 누르세요.", "ベンチは空でマスク中です。アドレスを貼り付けるか、サンプルを試すを押してください。", "檢測台目前空置並已遮蔽。請貼上地址或按「試用樣本」。"],
    "v.reading": ["Reading 7 public EVM chains…", "공개 EVM 체인 7개를 읽는 중…", "7 つの公開 EVM チェーンを読み取り中…", "正在讀取 7 條公開 EVM 鏈…"],
    "v.clean": ["No outgoing signature found on the 7 chains checked.", "확인한 7개 체인에서 송신 서명을 찾지 못했습니다.", "確認した 7 チェーンで送信の署名は見つかりませんでした。", "在已檢查的 7 條鏈上未發現發出交易的簽名。"],
    "v.contract": ["Contract code detected. Inspect controller keys on the boards below.", "컨트랙트 코드가 감지되었습니다. 아래 보드에서 제어자 키를 확인하세요.", "コントラクトコードを検出しました。下のボードで管理者の鍵を確認してください。", "偵測到合約程式碼。請在下方榜單查看控制者的公鑰。"],
    "v.match": ["Match. All 40 characters match the pasted address.", "일치. 40자 모두 붙여넣은 주소와 일치합니다.", "一致。40 文字すべてが貼り付けたアドレスと一致しました。", "吻合。40 個字元全部與所貼地址相同。"],
    "v.miss": ["No match. Nothing is claimed.", "불일치. 아무것도 주장하지 않습니다.", "不一致。何も主張しません。", "不吻合。不作任何結論。"],
    "sr.key": ["Public key, rebuilt", "재구성된 공개키", "再構築した公開鍵", "已重建的公鑰"],
    "tag.sim": ["SIMULATION · sample scan", "시뮬레이션 · 샘플 스캔", "シミュレーション · サンプルスキャン", "模擬 · 樣本掃描"],
    "tag.reading": ["LIVE · reading public chain data", "라이브 · 공개 체인 데이터 읽는 중", "ライブ · 公開チェーンデータを読み取り中", "即時 · 正在讀取公開鏈上資料"],
    "tag.live": ["LIVE · read {date} · public chain data", "라이브 · {date} 읽음 · 공개 체인 데이터", "ライブ · {date} 読み取り · 公開チェーンデータ", "即時 · {date} 讀取 · 公開鏈上資料"],
    "score.capIdle": ["40 key + 25 value + 15 time + 10 reach + 10 controls", "키 40 + 가치 25 + 시간 15 + 도달 10 + 제어 10", "鍵 40 + 価値 25 + 期間 15 + 到達 10 + 管理 10", "公鑰 40 + 價值 25 + 時間 15 + 覆蓋 10 + 控制 10"],
    "score.cap": ["{a} key + {b} value + {c} time + {d} reach + {e} controls = {t}", "키 {a} + 가치 {b} + 시간 {c} + 도달 {d} + 제어 {e} = {t}", "鍵 {a} + 価値 {b} + 期間 {c} + 到達 {d} + 管理 {e} = {t}", "公鑰 {a} + 價值 {b} + 時間 {c} + 覆蓋 {d} + 控制 {e} = {t}"],

    /* motion / menu / rail */
    "mo.drawerFull": ["Motion: full", "모션: 전체", "モーション：フル", "動態：完整"],
    "mo.drawerStill": ["Motion: still", "모션: 정지", "モーション：静止", "動態：靜止"],
    "mo.footFull": ["Full (play once)", "전체 (한 번 재생)", "フル（1 回再生）", "完整（播放一次）"],
    "mo.footStill": ["Still (final frames)", "정지 (최종 화면)", "静止（最終フレーム）", "靜止（最終畫面）"],
    "menu.open": ["Menu", "메뉴", "メニュー", "選單"],
    "menu.close": ["Close", "닫기", "閉じる", "關閉"],
    "rail.scan": ["SCAN", "스캔", "スキャン", "掃描"],
    "rail.proof": ["PROOF", "증명", "証明", "證明"],
    "rail.exhibits": ["EXHIBITS", "전시", "展示", "展品"],
    "rail.boards": ["BOARDS", "보드", "ボード", "榜單"],
    "rail.limits": ["LIMITS", "한계", "限界", "限制"],
    "rail.token": ["REGISTRY", "등록부", "登録簿", "登記冊"],

    /* ask */
    "chip.h1": ["Does exposed mean hacked?", "노출되면 해킹된 건가요?", "露出＝ハッキング？", "暴露即是被盜？"],
    "chip.h1q": ["Does exposed mean my funds are hacked or at risk today?", "노출되었다는 것은 내 자금이 해킹되었거나 지금 위험하다는 뜻인가요?", "露出しているということは、資金がハッキングされた、または今危険だという意味ですか？", "「已暴露」是否代表我的資金已被盜或現在有風險？"],
    "chip.h2": ["Why no connect wallet?", "왜 지갑 연결이 없나요?", "なぜウォレット接続がない？", "為何不設連接錢包？"],
    "chip.h2q": ["Why is there no connect wallet button on REVEALD?", "REVEALD에는 왜 지갑 연결 버튼이 없나요?", "REVEALD にウォレット接続ボタンがないのはなぜですか？", "為何 REVEALD 沒有「連接錢包」按鈕？"],
    "chip.h3": ["How is the score calculated?", "점수는 어떻게 계산하나요?", "スコアの計算方法は？", "分數如何計算？"],
    "chip.h3q": ["How is the 0 to 100 exposure score calculated?", "0~100 노출 점수는 어떻게 계산하나요?", "0〜100 の露出スコアはどのように計算されますか？", "0 至 100 的暴露分數是如何計算的？"],
    "chip.i1": ["How does secp256k1 recovery work?", "secp256k1 복원은 어떻게 작동하나요?", "secp256k1 の復元の仕組みは？", "secp256k1 還原如何運作？"],
    "chip.i1q": ["How does secp256k1 recovery work?", "secp256k1 공개키 복원은 어떻게 작동하나요?", "secp256k1 の公開鍵復元はどのように機能しますか？", "secp256k1 公鑰還原是如何運作的？"],
    "chip.i2": ["What does a score of 0 mean?", "점수 0은 무슨 뜻인가요?", "スコア 0 の意味は？", "0 分代表甚麼？"],
    "chip.i2q": ["Why does a receive-only address score 0?", "수신 전용 주소는 왜 0점인가요?", "受信専用アドレスがスコア 0 になるのはなぜですか？", "為何只收款的地址是 0 分？"],
    "chip.i3": ["Which chains are checked?", "어떤 체인을 확인하나요?", "どのチェーンを確認する？", "檢查哪些鏈？"],
    "chip.i3q": ["Which EVM chains does REVEALD check?", "REVEALD는 어떤 EVM 체인을 확인하나요?", "REVEALD はどの EVM チェーンを確認しますか？", "REVEALD 會檢查哪些 EVM 鏈？"],
    "chip.e1": ["Why did this score {n}?", "왜 {n}점인가요?", "なぜスコアは {n}？", "為何是 {n} 分？"],
    "chip.e1q": ["Why did this address score {n} out of 100?", "이 주소는 왜 100점 만점에 {n}점인가요?", "このアドレスが 100 点中 {n} 点なのはなぜですか？", "為何這個地址在 100 分中得 {n} 分？"],
    "chip.e2": ["Can I undo key exposure?", "키 노출을 되돌릴 수 있나요?", "鍵の露出は取り消せる？", "公鑰暴露可以撤回嗎？"],
    "chip.e2q": ["Can I undo or hide a public key once it is exposed on-chain?", "온체인에 한 번 노출된 공개키를 되돌리거나 숨길 수 있나요?", "オンチェーンで一度露出した公開鍵を取り消したり隠したりできますか？", "公鑰一旦在鏈上暴露，可以撤回或隱藏嗎？"],
    "chip.e3": ["Are my funds at risk today?", "지금 내 자금이 위험한가요?", "資金は今危険？", "我的資金現在有風險嗎？"],
    "chip.e3q": ["Does this exposure score mean funds are at risk right now?", "이 노출 점수는 자금이 지금 위험하다는 뜻인가요?", "この露出スコアは、資金が今まさに危険だという意味ですか？", "這個暴露分數是否代表資金此刻有風險？"],
    "chip.c1": ["Does 0 mean completely safe?", "0점이면 완전히 안전한가요?", "0 なら完全に安全？", "0 分即完全安全？"],
    "chip.c1q": ["Does a score of 0 mean this address is completely safe?", "점수 0은 이 주소가 완전히 안전하다는 뜻인가요?", "スコア 0 は、このアドレスが完全に安全だという意味ですか？", "0 分是否代表這個地址完全安全？"],
    "chip.c2": ["What off-chain signs are missed?", "어떤 오프체인 서명을 놓치나요?", "見逃すオフチェーン署名は？", "會漏掉哪些鏈下簽名？"],
    "chip.c2q": ["What kinds of signatures can REVEALD not see?", "REVEALD가 볼 수 없는 서명은 어떤 종류인가요?", "REVEALD が確認できない署名にはどんな種類がありますか？", "REVEALD 看不到哪些類型的簽名？"],
    "chip.k1": ["Why isn't a contract scored?", "왜 컨트랙트는 점수가 없나요?", "なぜコントラクトは採点しない？", "為何合約不計分？"],
    "chip.k1q": ["Why isn't a smart contract scored directly here?", "스마트 컨트랙트는 왜 여기서 직접 점수를 매기지 않나요?", "スマートコントラクトをここで直接採点しないのはなぜですか？", "為何這裏不直接為智能合約計分？"],
    "chip.k2": ["Who holds contract risk?", "컨트랙트 위험은 누가 지나요?", "コントラクトのリスクは誰に？", "合約風險由誰承擔？"],
    "chip.k2q": ["Where does quantum exposure sit for a smart contract?", "스마트 컨트랙트의 양자 노출은 어디에 있나요?", "スマートコントラクトの量子露出はどこにありますか？", "智能合約的量子暴露在於哪裏？"],
    "ask.heroLbl": ["Ask REVEALD · method & score", "REVEALD에 묻기 · 방법과 점수", "REVEALD に質問 · 方法とスコア", "問 REVEALD · 方法與分數"],
    "ask.heroLblAddr": ["Ask REVEALD · method & {addr}", "REVEALD에 묻기 · 방법과 {addr}", "REVEALD に質問 · 方法と {addr}", "問 REVEALD · 方法與 {addr}"],
    "ask.resLbl": ["Ask about this result", "이 결과에 대해 묻기", "この結果について質問", "就此結果發問"],
    "ask.resLblAddr": ["Ask about {addr}", "{addr}에 대해 묻기", "{addr} について質問", "就 {addr} 發問"],
    "ask.resLblSample": ["Ask about {addr} (sample)", "{addr}에 대해 묻기 (샘플)", "{addr} について質問（サンプル）", "就 {addr} 發問（樣本）"],
    "ask.checking": ["Checking the facts…", "사실을 확인하는 중…", "事実を確認中…", "正在核對事實…"],
    "ask.unavail": ["Explainer unavailable right now. The facts above still apply, and the full method is in Docs.", "지금은 설명 기능을 사용할 수 없습니다. 위의 사실은 그대로 유효하며, 전체 방법은 Docs에 있습니다.", "現在、解説は利用できません。上の事実はそのまま有効で、方法の全体は Docs にあります。", "解說功能暫時未能使用。上方事實依然成立，完整方法載於 Docs。"],
    "ask.hidden": ["[sensitive input hidden]", "[민감한 입력 숨김]", "［機密入力を非表示］", "［敏感內容已隱藏］"],

    /* buttons */
    "btn.copy": ["Copy", "복사", "コピー", "複製"],
    "btn.copied": ["Copied", "복사됨", "コピーしました", "已複製"],
    "btn.copyKey": ["Copy rebuilt key", "재구성한 키 복사", "再構築した鍵をコピー", "複製已重建的公鑰"],
    "btn.selectKey": ["Select the key text instead", "대신 키 텍스트를 선택하세요", "代わりに鍵のテキストを選択してください", "請改為選取公鑰文字"],
    "btn.explorer": ["Explorer", "익스플로러", "エクスプローラー", "區塊瀏覽器"],
    "btn.runAbove": ["Run this scan above", "위에서 이 스캔 실행", "上でこのスキャンを実行", "在上方執行這次掃描"],
    "btn.fillSample": ["Fill with the sample", "샘플로 채우기", "サンプルで埋める", "以樣本填入"],

    /* boards */
    "bf.who": ["who can change it", "변경 권한", "変更できる者", "誰可修改"],
    "bf.signers": ["signer keys public", "공개된 서명자 키", "公開済みの署名者の鍵", "已公開的簽署人公鑰"],
    "bf.owner": ["owner key public", "소유자 키 공개", "オーナー鍵の公開", "擁有者公鑰已公開"],
    "bf.value": ["value behind it", "걸린 가치", "背後の価値", "背後價值"],
    "bf.upgrade": ["upgrade key public", "업그레이드 키 공개", "アップグレード鍵の公開", "升級公鑰已公開"],
    "fp.real": ["rebuilt key · first 32 hex (flip-dot resolve) · 128 bits below", "재구성한 키 · 처음 32 hex (플립닷 표시) · 아래 128비트", "再構築した鍵 · 先頭 32 hex（フリップドット表示）· 下に 128 ビット", "已重建公鑰 · 首 32 位 hex（翻點顯示）· 下方 128 位元"],
    "fp.sample": ["sample row · keys are never invented", "샘플 행 · 키는 절대 지어내지 않습니다", "サンプル行 · 鍵を捏造することはありません", "樣本列 · 絕不虛構公鑰"],
    "bs.rows": ["rows", "행", "行数", "列數"],
    "bs.keyed": ["key public", "키 공개", "鍵の公開", "公鑰已公開"],
    "bs.top": ["highest score", "최고 점수", "最高スコア", "最高分"],
    "bs.median": ["median score", "중앙값 점수", "スコアの中央値", "分數中位數"],
    "b.real.sub": ["real chain data · read {date}", "실제 체인 데이터 · {date} 읽음", "実際のチェーンデータ · {date} 読み取り", "真實鏈上資料 · {date} 讀取"],
    "b.real.who": ["Public address, used for the sample scan", "샘플 스캔에 쓰인 공개 주소", "サンプルスキャンに使う公開アドレス", "用於樣本掃描的公開地址"],
    "b.real.status": ["Key public", "키 공개", "鍵は公開済み", "公鑰已公開"],
    "b.bridge.name": ["Bridge", "브리지", "ブリッジ", "跨鏈橋"],
    "b.bridge.who": ["Upgrade: 5-of-8 multisig, 48-hour delay", "업그레이드: 8명 중 5명 멀티시그, 48시간 지연", "アップグレード：8 人中 5 人のマルチシグ、48 時間の遅延", "升級：8 人中 5 人多簽，延遲 48 小時"],
    "b.bridge.status": ["6 of 8 signer keys public", "서명자 키 8개 중 6개 공개", "署名者の鍵 8 本中 6 本が公開", "8 個簽署人公鑰中 6 個已公開"],
    "b.bridge.whoF": ["Five of eight signers, after a 48-hour delay", "8명 중 5명의 서명자, 48시간 지연 후", "8 人中 5 人の署名者、48 時間の遅延のあと", "8 位簽署人中的 5 位，延遲 48 小時後"],
    "b.bridge.signers": ["6 of 8, so the threshold is reachable with public keys alone", "8개 중 6개이므로 공개된 키만으로 임계값에 도달할 수 있습니다", "8 本中 6 本。公開済みの鍵だけで閾値に届きます", "8 個中 6 個，單憑已公開的公鑰便可達到門檻"],
    "b.bridge.value": ["Large; locked funds sit behind the upgrade path", "큼. 잠긴 자금이 업그레이드 경로 뒤에 있습니다", "大きい。ロックされた資金がアップグレード経路の背後にあります", "龐大；鎖定資金就在升級路徑背後"],
    "b.stock.name": ["Stock token", "주식 토큰", "株式トークン", "股票代幣"],
    "b.stock.who": ["Owner: one wallet", "소유자: 지갑 하나", "オーナー：ウォレット 1 つ", "擁有者：單一錢包"],
    "b.stock.status": ["Owner key public", "소유자 키 공개", "オーナー鍵は公開済み", "擁有者公鑰已公開"],
    "b.stock.whoF": ["One wallet can mint, pause and upgrade", "지갑 하나가 발행, 일시정지, 업그레이드를 할 수 있습니다", "1 つのウォレットが発行、一時停止、アップグレードを行えます", "單一錢包可鑄幣、暫停及升級"],
    "b.stock.owner": ["Yes, since its first transaction", "예, 첫 트랜잭션 이후로", "はい、最初のトランザクション以来", "是，自其第一筆交易起"],
    "b.stock.value": ["Every holder’s balance depends on that one key", "모든 보유자의 잔액이 그 키 하나에 달려 있습니다", "すべての保有者の残高がその 1 本の鍵に依存します", "每位持有人的結餘都取決於那一把公鑰"],
    "b.factory.name": ["Launchpad factory", "런치패드 팩토리", "ローンチパッドのファクトリー", "發行平台工廠合約"],
    "b.factory.who": ["Admin: 2-of-3 multisig", "관리자: 3명 중 2명 멀티시그", "管理者：3 人中 2 人のマルチシグ", "管理員：3 人中 2 人多簽"],
    "b.factory.status": ["3 of 3 signer keys public", "서명자 키 3개 모두 공개", "署名者の鍵 3 本すべて公開", "3 個簽署人公鑰全部已公開"],
    "b.factory.whoF": ["Two of three signers", "3명 중 2명의 서명자", "3 人中 2 人の署名者", "3 位簽署人中的 2 位"],
    "b.factory.signers": ["3 of 3", "3개 중 3개", "3 本中 3 本", "3 個中 3 個"],
    "b.factory.value": ["Fees and every pool the factory creates", "수수료와 팩토리가 만드는 모든 풀", "手数料と、ファクトリーが作るすべてのプール", "手續費及工廠建立的每個資金池"],
    "b.hashwallet.name": ["Hash-signature wallet", "해시 서명 지갑", "ハッシュ署名ウォレット", "雜湊簽名錢包"],
    "b.hashwallet.who": ["Owner signs with a hash-based scheme", "소유자가 해시 기반 방식으로 서명", "オーナーはハッシュベース方式で署名", "擁有者以雜湊簽名方案簽署"],
    "b.hashwallet.status": ["Upgrade key public", "업그레이드 키 공개", "アップグレード鍵は公開済み", "升級公鑰已公開"],
    "b.hashwallet.whoF": ["Owner signatures are hash-based and not exposed. The upgrade key is an ordinary wallet.", "소유자 서명은 해시 기반이라 노출되지 않습니다. 업그레이드 키는 평범한 지갑입니다.", "オーナーの署名はハッシュベースで露出しません。アップグレード鍵は普通のウォレットです。", "擁有者的簽名以雜湊為基礎，不會暴露。升級公鑰則是一個普通錢包。"],
    "b.hashwallet.upgrade": ["Yes. The strong lock has an ordinary back door.", "예. 튼튼한 자물쇠에 평범한 뒷문이 있습니다.", "はい。頑丈な錠に、普通の裏口があります。", "是。堅固的鎖旁邊留了一道普通的後門。"],
    "b.hashwallet.value": ["Deposits held by the wallet contract", "지갑 컨트랙트가 보관하는 예치금", "ウォレットコントラクトが保有する預け入れ資金", "錢包合約持有的存款"],
    "b.hot.name": ["Exchange hot wallet", "거래소 핫월렛", "取引所のホットウォレット", "交易所熱錢包"],
    "b.hot.who": ["Exchange, labelled on explorers", "익스플로러에 라벨이 붙은 거래소", "エクスプローラーでラベル付けされた取引所", "交易所，區塊瀏覽器上有標籤"],
    "b.hot.status": ["Key public", "키 공개", "鍵は公開済み", "公鑰已公開"],
    "b.hot.since": ["2 Mar 2021", "2 Mar 2021", "2 Mar 2021", "2 Mar 2021"],
    "b.hot.value": ["Above 1,000 ETH", "1,000 ETH 이상", "1,000 ETH 超", "超過 1,000 ETH"],
    "b.hot.sig": ["5 of 5 chains checked", "확인한 5개 체인 중 5개", "確認した 5 チェーン中 5", "已檢查 5 條鏈中的 5 條"],
    "b.treasury.name": ["Fund treasury", "펀드 트레저리", "ファンドのトレジャリー", "基金庫房"],
    "b.treasury.who": ["Single-signer treasury", "단일 서명자 트레저리", "単一署名者のトレジャリー", "單一簽署人庫房"],
    "b.treasury.status": ["Key public", "키 공개", "鍵は公開済み", "公鑰已公開"],
    "b.treasury.since": ["17 Aug 2022", "17 Aug 2022", "17 Aug 2022", "17 Aug 2022"],
    "b.treasury.value": ["About 900 ETH", "약 900 ETH", "約 900 ETH", "約 900 ETH"],
    "b.treasury.sig": ["3 of 5 chains checked", "확인한 5개 체인 중 3개", "確認した 5 チェーン中 3", "已檢查 5 條鏈中的 3 條"],
    "b.cold.name": ["Cold vault", "콜드 볼트", "コールド保管庫", "冷儲存庫"],
    "b.cold.who": ["Receive-only, never signed", "수신 전용, 서명한 적 없음", "受信専用、署名履歴なし", "只收款，從未簽名"],
    "b.cold.status": ["No signature found", "서명 없음", "署名なし", "未發現簽名"],
    "b.cold.statusF": ["Never sent a transaction on 5 chains checked", "확인한 5개 체인에서 트랜잭션을 보낸 적 없음", "確認した 5 チェーンで送信履歴なし", "在已檢查的 5 條鏈上從未發出交易"],
    "b.cold.means": ["Nothing to reveal. This is the habit worth copying.", "드러낼 것이 없습니다. 따라 할 만한 습관입니다.", "明らかにするものはありません。真似したい習慣です。", "沒有可揭示的內容。這是值得仿效的習慣。"],

    /* token / contracts */
    "tk.theToken": ["The token", "토큰", "トークン", "代幣"],
    "tk.trades": ["{name} trades on {where}.", "{name}은(는) {where}에서 거래됩니다.", "{name} は {where} で取引されています。", "{name} 在 {where} 交易。"],
    "tk.ca": ["contract address", "컨트랙트 주소", "コントラクトアドレス", "合約地址"],
    "tk.network": ["network", "네트워크", "ネットワーク", "網絡"],
    "tk.venueNote": ["venue note", "거래처 참고", "取引所に関する注記", "交易平台備註"],
    "tk.venueLive": ["$REVEALD is the REVEALD project token on Pons, a third-party launchpad on Robinhood Chain (Arbitrum Orbit L2, chain ID 4663). It carries no promise of value or return; third-party launchpad contracts and L2 network operators carry risk, including total loss.", "$REVEALD는 Robinhood Chain(Arbitrum Orbit L2, 체인 ID 4663) 위의 제3자 런치패드인 Pons에서 거래되는 REVEALD 프로젝트 토큰입니다. 가치나 수익을 보장하지 않으며, 제3자 런치패드 컨트랙트와 L2 네트워크 운영자 위험(전액 손실 가능성 포함)이 따릅니다.", "$REVEALD は Robinhood Chain（Arbitrum Orbit L2、チェーン ID 4663）上のサードパーティ製ローンチパッド Pons で取引される REVEALD プロジェクトトークンです。価値やリターンの保証はなく、サードパーティのローンチパッドコントラクトや L2 ネットワーク運営者に伴うリスク（全額損失を含む）があります。", "$REVEALD 是 REVEALD 項目代幣，透過 Robinhood Chain（Arbitrum Orbit L2，鏈 ID 4663）上的第三方發行平台 Pons 交易。持有本代幣不保證任何價值或回報；第三方發行平台合約及 L2 網絡營運者均涉及風險，包括全部損失。"],
    "tk.revealed": ["The contract address is revealed at launch, here first.", "컨트랙트 주소는 출시 때 여기에서 가장 먼저 공개됩니다.", "コントラクトアドレスはローンチ時に、まずここで公開します。", "合約地址會在推出時首先於此公佈。"],
    "tk.venue": ["venue", "거래처", "取引所", "交易平台"],
    "tk.howCheck": ["how to check it", "확인 방법", "確認方法", "如何核實"],
    "tk.howCheckD": ["The address will appear in this block and in Official contracts beside it. Nothing posted anywhere else counts.", "주소는 이 블록과 옆의 공식 컨트랙트에 표시됩니다. 다른 곳에 게시된 것은 인정되지 않습니다.", "アドレスはこの欄と、隣の公式コントラクトに表示されます。他の場所に掲載されたものは無効です。", "地址會在此欄及旁邊的「官方合約」顯示。其他地方發佈的一律不算。"],
    "tk.venuePre": ["The REVEALD token launches on Pons, a third-party launchpad on Robinhood Chain (Arbitrum Orbit L2, chain ID 4663). It carries no promise of value or return; check official addresses and network status here before interacting, as launchpad contracts and L2 network operators carry risk.", "REVEALD 토큰은 Robinhood Chain(Arbitrum Orbit L2, 체인 ID 4663) 위의 제3자 런치패드인 Pons에서 출시됩니다. 가치나 수익을 보장하지 않으며, 런치패드 컨트랙트와 L2 네트워크 운영자 위험이 따르므로 이용 전에 여기에서 공식 주소와 네트워크 상태를 확인하세요.", "REVEALD トークンは Robinhood Chain（Arbitrum Orbit L2、チェーン ID 4663）上のサードパーティ製ローンチパッド Pons でローンチ予定です。価値やリターンの保証はなく、ローンチパッドコントラクトや L2 ネットワーク運営者に伴うリスクがあるため、利用前にここで公式アドレスとネットワーク状態を確認してください。", "REVEALD 代幣將於 Robinhood Chain（Arbitrum Orbit L2，鏈 ID 4663）上的第三方發行平台 Pons 推出。持有本代幣不保證任何價值或回報；由於發行平台合約及 L2 網絡營運者均涉及風險，互動前請先在此核實官方地址及網絡狀態。"],
    "oc.atLaunch": ["Published here at launch.", "출시 때 여기에 게시됩니다.", "ローンチ時にここで公開します。", "推出時在此公佈。"],
    "oc.until": ["until then", "그 전까지", "それまでは", "在此之前"],
    "oc.untilD": ["This list is empty on purpose. An address shared anywhere else first is not REVEALD’s.", "이 목록은 의도적으로 비어 있습니다. 다른 곳에서 먼저 공유된 주소는 REVEALD의 것이 아닙니다.", "このリストは意図的に空です。他の場所で先に共有されたアドレスは REVEALD のものではありません。", "此列表刻意留空。任何先在別處流傳的地址都不屬於 REVEALD。"],
    "oc.anti": ["anti-clone rule", "복제 방지 규칙", "なりすまし防止ルール", "防冒充規則"],
    "oc.antiD": ["Verify every address by exact 40-hex match here before copying.", "복사하기 전에 모든 주소가 여기와 40자리 hex까지 정확히 일치하는지 확인하세요.", "コピーする前に、すべてのアドレスがここと 40 桁の hex まで完全に一致するか確認してください。", "複製前，請逐一核對每個地址與此處的 40 位 hex 完全相同。"],

    /* footer wordmark */
    "fw.await": ["Key-derived register mark · awaiting scan", "키에서 나온 등록 마크 · 스캔 대기 중", "鍵から生成した登録マーク · スキャン待ち", "由公鑰生成的登記標記 · 等待掃描"],
    "fw.sample": ["Key-derived register mark · sample key {key} (SIMULATION)", "키에서 나온 등록 마크 · 샘플 키 {key} (시뮬레이션)", "鍵から生成した登録マーク · サンプル鍵 {key}（シミュレーション）", "由公鑰生成的登記標記 · 樣本公鑰 {key}（模擬）"],
    "fw.live": ["Key-derived register mark · live key {key} ({addr})", "키에서 나온 등록 마크 · 라이브 키 {key} ({addr})", "鍵から生成した登録マーク · ライブ鍵 {key}（{addr}）", "由公鑰生成的登記標記 · 即時公鑰 {key}（{addr}）"],
    "fw.right": ["bytes 00–55 of secp256k1 pubkey · 7 × 8-hex stamps", "secp256k1 공개키의 바이트 00–55 · 8-hex 스탬프 7개", "secp256k1 公開鍵のバイト 00–55 · 8 hex のスタンプ × 7", "secp256k1 公鑰第 00–55 字節 · 7 個 8 位 hex 印記"],

    /* scenes: shared */
    "src.masked": ["masked · awaiting scan", "마스킹됨 · 스캔 대기 중", "マスク中 · スキャン待ち", "已遮蔽 · 等待掃描"],
    "src.sim": ["SIMULATION · sample {addr}", "시뮬레이션 · 샘플 {addr}", "シミュレーション · サンプル {addr}", "模擬 · 樣本 {addr}"],
    "src.live": ["LIVE · {addr} · {date}", "라이브 · {addr} · {date}", "ライブ · {addr} · {date}", "即時 · {addr} · {date}"],
    "sw.masked": ["masked", "마스킹됨", "マスク中", "已遮蔽"],
    "sw.noSig": ["no signature", "서명 없음", "署名なし", "沒有簽名"],
    "sw.contract": ["contract", "컨트랙트", "コントラクト", "合約"],
    "sw.sample": ["simulation", "시뮬레이션", "シミュレーション", "模擬"],
    "sw.live": ["live", "라이브", "ライブ", "即時"],
    "ex.maskedWhy": ["Masked until a scan lands. Nothing here is drawn from invented data.", "스캔 결과가 들어올 때까지 가려져 있습니다. 지어낸 데이터로 그리는 것은 없습니다.", "スキャン結果が届くまでマスクしています。捏造したデータから描くものはありません。", "掃描結果出來前保持遮蔽。這裏不會用虛構資料繪圖。"],

    /* bench */
    "bench.masked": ["masked · awaiting scan", "마스킹됨 · 스캔 대기 중", "マスク中 · スキャン待ち", "已遮蔽 · 等待掃描"],
    "bench.reading": ["reading public chains…", "공개 체인 읽는 중…", "公開チェーンを読み取り中…", "正在讀取公開鏈…"],
    "bench.sample": ["X‖Y rebuilt · SIMULATION sample", "X‖Y 재구성 · 시뮬레이션 샘플", "X‖Y 再構築 · シミュレーションのサンプル", "X‖Y 已重建 · 模擬樣本"],
    "bench.live": ["X‖Y rebuilt · LIVE {addr}", "X‖Y 재구성 · 라이브 {addr}", "X‖Y 再構築 · ライブ {addr}", "X‖Y 已重建 · 即時 {addr}"],
    "bench.contract": ["contract · no key of its own", "컨트랙트 · 자체 키 없음", "コントラクト · 独自の鍵なし", "合約 · 本身沒有公鑰"],
    "bench.clean": ["no signature found · nothing to draw", "서명 없음 · 그릴 것 없음", "署名なし · 描くものなし", "未發現簽名 · 沒有可繪的內容"],
    "bench.notDrawn": ["signature found · key not drawn", "서명 발견 · 키는 그리지 않음", "署名あり · 鍵は描画せず", "發現簽名 · 未繪出公鑰"],
    "bench.pause": ["Pause sweep", "스윕 일시정지", "スイープを一時停止", "暫停掃描線"],
    "bench.resume": ["Resume sweep", "스윕 재개", "スイープを再開", "繼續掃描線"],
    "bench.sr": ["Bench shows the rebuilt public key. X starts {x}, Y starts {y}.", "벤치에 재구성된 공개키가 표시됩니다. X는 {x}로, Y는 {y}로 시작합니다.", "ベンチに再構築した公開鍵を表示しています。X は {x}、Y は {y} で始まります。", "檢測台顯示已重建的公鑰。X 以 {x} 開頭，Y 以 {y} 開頭。"],
    "obj.pause": ["Pause", "일시정지", "一時停止", "暫停"],
    "obj.play": ["Play", "재생", "再生", "播放"],
    "vault.masked": ["40 pins, one per address character · locked until a scan", "핀 40개, 주소 문자마다 하나 · 스캔 전까지 잠김", "ピン 40 本、アドレスの 1 文字に 1 本 · スキャンまでロック", "40 支插銷，每個地址字元一支 · 掃描前保持上鎖"],
    "vault.set": ["setting pins · {k} of 40 read · {n} agree", "핀 설정 중 · 40개 중 {k}개 읽음 · {n}개 일치", "ピンを設定中 · 40 本中 {k} 本読み取り · {n} 本一致", "設定插銷 · 已讀 {k}/40 · {n} 個吻合"],
    "vault.open": ["40 of 40 agree · the door opens on the rebuilt key", "40개 중 40개 일치 · 문이 열리고 재구성된 키가 보임", "40 本中 40 本一致 · 扉が開き、再構築した鍵が現れる", "40/40 吻合 · 門打開，裏面是重建的公鑰"],
    "vault.shut": ["{n} of 40 agree · the door stays shut", "40개 중 {n}개 일치 · 문은 닫힌 채로", "40 本中 {n} 本一致 · 扉は閉じたまま", "{n}/40 吻合 · 門保持關閉"],
    "claw.masked": ["the claw waits · no block range until a scan", "집게 대기 중 · 스캔 전에는 블록 범위 없음", "クローは待機中 · スキャンまでブロック範囲なし", "夾子待命 · 掃描前沒有區塊範圍"],
    "claw.go": ["probing block {b}…", "블록 {b} 조회 중…", "ブロック {b} を照会中…", "正在查詢區塊 {b}…"],
    "claw.probe": ["block {b} → {r}", "블록 {b} → {r}", "ブロック {b} → {r}", "區塊 {b} → {r}"],
    "claw.found": ["first signed block {b} · {c} · lifted", "첫 서명 블록 {b} · {c} · 들어 올림", "最初の署名ブロック {b} · {c} · 持ち上げ", "首個簽名區塊 {b} · {c} · 已夾起"],
    "cut.masked": ["a blank key passes uncut · no bytes until a scan", "빈 키가 깎이지 않고 지나감 · 스캔 전에는 바이트 없음", "未加工の鍵が通り過ぎる · スキャンまでバイトなし", "空白鑰匙未經切割便經過 · 掃描前沒有字節"],
    "cut.nokey": ["no public key rebuilt for this address · nothing to cut", "이 주소의 공개키가 재구성되지 않음 · 깎을 것 없음", "このアドレスの公開鍵は再構築されていない · 削るものなし", "此地址沒有重建的公鑰 · 無可切割"],
    "cut.tooth": ["tooth {i} of 16 · byte {o} = 0x{v} · depth {d}", "16개 중 {i}번째 톱니 · 바이트 {o} = 0x{v} · 깊이 {d}", "16 本中 {i} 本目の歯 · バイト {o} = 0x{v} · 深さ {d}", "第 {i}/16 齒 · 字節 {o} = 0x{v} · 深度 {d}"],
    "cut.done": ["16 teeth cut from bytes 00 to 15 of X · depth = 1 + byte mod 5", "X의 바이트 00~15로 톱니 16개를 깎음 · 깊이 = 1 + 바이트 mod 5", "X のバイト 00〜15 から歯を 16 本削り出し · 深さ = 1 + バイト mod 5", "以 X 的字節 00 至 15 切出 16 齒 · 深度 = 1 + 字節 mod 5"],
    "glass.masked": ["the glass is empty · no first signature until a scan", "모래시계가 비어 있음 · 스캔 전에는 첫 서명 없음", "砂時計は空 · スキャンまで最初の署名なし", "沙漏是空的 · 掃描前沒有首個簽名"],
    "glass.undated": ["no dated first signature for this address · nothing to pour", "이 주소에는 날짜가 있는 첫 서명이 없음 · 흘릴 것 없음", "このアドレスには日付付きの最初の署名がない · 落とす砂なし", "此地址沒有附日期的首個簽名 · 沒有沙可流"],
    "glass.n": ["{n} months since the first signature ({y}) · 1 grain = 1 month · 12 to a row", "첫 서명({y}) 이후 {n}개월 · 알갱이 1개 = 1개월 · 한 줄에 12개", "最初の署名（{y}）から {n} か月 · 1 粒 = 1 か月 · 1 列に 12 粒", "自首個簽名（{y}）起 {n} 個月 · 1 粒 = 1 個月 · 每行 12 粒"],
    "glass.nPer": ["{n} months since the first signature ({y}) · 1 grain = {p} months", "첫 서명({y}) 이후 {n}개월 · 알갱이 1개 = {p}개월", "最初の署名（{y}）から {n} か月 · 1 粒 = {p} か月", "自首個簽名（{y}）起 {n} 個月 · 1 粒 = {p} 個月"],
    "meter.masked": ["the needle rests at 0 · no score until a scan", "바늘이 0에 머묾 · 스캔 전에는 점수 없음", "針は 0 で静止 · スキャンまでスコアなし", "指針停在 0 · 掃描前沒有分數"],
    "meter.none": ["not scored · no public key was rebuilt for this address", "점수 없음 · 이 주소의 공개키가 재구성되지 않음", "スコアなし · このアドレスの公開鍵は再構築されていない", "未評分 · 此地址沒有重建的公鑰"],
    "meter.sum": ["{a} + {b} + {c} + {d} + {e} = {t} / 100 · key, value, time, reach, controls", "{a} + {b} + {c} + {d} + {e} = {t} / 100 · 키, 가치, 시간, 범위, 통제", "{a} + {b} + {c} + {d} + {e} = {t} / 100 · 鍵・価値・時間・範囲・管理", "{a} + {b} + {c} + {d} + {e} = {t} / 100 · 公鑰、價值、時間、範圍、控制"],
    "pipes.masked": ["the pipes are dry · no chains read until a scan", "파이프가 비어 있음 · 스캔 전에는 체인을 읽지 않음", "パイプは空 · スキャンまでチェーンは読まない", "管道是乾的 · 掃描前不讀取任何鏈"],
    "pipes.n": ["the same key flows to {n} of {of} chains read · packets only where transactions were sent", "같은 키가 읽은 {of}개 체인 중 {n}개로 흐름 · 트랜잭션을 보낸 곳에만 패킷", "同じ鍵が読み取った {of} チェーン中 {n} チェーンへ流れる · 送信のあったところだけにパケット", "同一公鑰流向已讀 {of} 條鏈中的 {n} 條 · 只有發送過交易的鏈才有封包"],
    "gate.you": ["you", "당신", "あなた", "你"],
    "gate.addr": ["0x address", "0x 주소", "0x アドレス", "0x 地址"],
    "gate.sig": ["signature", "서명", "署名", "簽名"],
    "gate.key": ["private key", "개인키", "秘密鍵", "私鑰"],
    "gate.pass": ["{x} crosses the line · public, already on chain", "{x}는 선을 넘음 · 공개 정보, 이미 체인에 있음", "{x} は線を越える · 公開情報、すでにチェーン上にある", "{x} 越過界線 · 公開資料，早已在鏈上"],
    "gate.refuse": ["{x} is turned back · REVEALD never asks for it", "{x}는 되돌려짐 · REVEALD는 절대 요청하지 않음", "{x} は押し戻される · REVEALD は決して求めない", "{x} 被擋回 · REVEALD 從不索取"],
    "bench.hoverMasked": ["byte {o} · {h} · masked until a scan", "바이트 {o} · {h} · 스캔 전까지 가려짐", "バイト {o} · {h} · スキャンまでマスク", "字節 {o} · {h} · 掃描前保持遮蔽"],
    "bench.hoverKey": ["byte {o} · {h} · 0x{v}", "바이트 {o} · {h} · 0x{v}", "バイト {o} · {h} · 0x{v}", "字節 {o} · {h} · 0x{v}"],
    "bench.foot": ["128 hex · {n} resolved", "128 hex · {n}개 확인", "128 hex · {n} 解決", "128 hex · 已解出 {n}"],

    /* chain band */
    "cb.idle": ["IDLE · paste an address to query live", "대기 · 주소를 붙여넣으면 실시간 조회", "待機 · アドレスを貼り付けるとライブで照会", "待命 · 貼上地址即時查詢"],
    "cb.reading": ["LIVE · querying 7 chains…", "라이브 · 체인 7개 조회 중…", "ライブ · 7 チェーンを照会中…", "即時 · 正在查詢 7 條鏈…"],
    "cb.sim": ["SIMULATION · sample nonces ({date})", "시뮬레이션 · 샘플 nonce ({date})", "シミュレーション · サンプルの nonce（{date}）", "模擬 · 樣本 nonce（{date}）"],
    "cb.live": ["LIVE · {addr} · {date}", "라이브 · {addr} · {date}", "ライブ · {addr} · {date}", "即時 · {addr} · {date}"],
    "cb.roleKey": ["key recovery", "키 복원", "鍵の復元", "還原公鑰"],
    "cb.roleNonce": ["nonce reach", "nonce 도달 범위", "nonce 到達範囲", "nonce 覆蓋"],
    "cb.await": ["awaiting scan", "스캔 대기 중", "スキャン待ち", "等待掃描"],
    "cb.checking": ["checking", "확인 중", "確認中", "檢查中"],
    "cb.sent": ["{n} sent", "{n}건 전송", "{n} 件送信", "已發送 {n} 筆"],

    /* proof scrub */
    "pf.await": ["awaiting scan", "스캔 대기 중", "スキャン待ち", "等待掃描"],
    "pf.maskedT": ["masked · this stage draws only the visitor's own scan", "마스킹됨 · 이 단계는 방문자 자신의 스캔만 그립니다", "マスク中 · このステージは訪問者自身のスキャンだけを描きます", "已遮蔽 · 此步驟只會繪出訪客自己的掃描"],
    "pf.maskedWhy": ["Nothing to inspect yet. Scan an address above, or fill the bench with the sample.", "아직 살펴볼 것이 없습니다. 위에서 주소를 스캔하거나 샘플로 벤치를 채우세요.", "まだ確認するものがありません。上でアドレスをスキャンするか、サンプルでベンチを埋めてください。", "暫時未有可檢視的內容。請在上方掃描地址，或以樣本填入檢測台。"],
    "pf.cleanWhy": ["This scan found no signature, so there is no key to draw.", "이 스캔에서는 서명을 찾지 못했으므로 그릴 키가 없습니다.", "このスキャンでは署名が見つからなかったため、描く鍵がありません。", "這次掃描未發現簽名，因此沒有公鑰可繪。"],
    "pf.contractWhy": ["This address is a contract. A contract has no key of its own to draw.", "이 주소는 컨트랙트입니다. 컨트랙트에는 그릴 자체 키가 없습니다.", "このアドレスはコントラクトです。コントラクトには描くべき独自の鍵がありません。", "這個地址是合約。合約本身沒有公鑰可繪。"],
    "pf.noProofWhy": ["A signature exists, but this version could not rebuild the key from it, so nothing is drawn.", "서명은 있지만 이 버전에서는 그것으로 키를 재구성하지 못해 아무것도 그리지 않습니다.", "署名はありますが、このバージョンではそこから鍵を再構築できなかったため、何も描きません。", "簽名存在，但此版本未能從中重建公鑰，因此不繪出任何內容。"],
    "pf.t1": ["01 · SIGNATURE r‖s (128 HEX)", "01 · 서명 r‖s (128 HEX)", "01 · 署名 r‖s（128 HEX）", "01 · 簽名 r‖s（128 HEX）"],
    "pf.t2": ["02 · CORE-MEMORY PLANE · X‖Y (64 BYTES)", "02 · 코어 메모리 평면 · X‖Y (64바이트)", "02 · コアメモリ面 · X‖Y（64 バイト）", "02 · 磁芯記憶平面 · X‖Y（64 字節）"],
    "pf.t3": ["03 · KECCAK-256 FOLD → LAST 40 MATCH", "03 · KECCAK-256 접기 → 마지막 40자 일치", "03 · KECCAK-256 畳み込み → 末尾 40 文字の一致", "03 · KECCAK-256 摺疊 → 最後 40 位吻合"],
    "pf.t4": ["04 · PRINTED SCORE SUM (0–100)", "04 · 표시된 점수 합계 (0–100)", "04 · 表示されたスコア合計（0–100）", "04 · 列出的分數總和（0–100）"],
    "pf.step": ["STEP {n} / 4", "단계 {n} / 4", "ステップ {n} / 4", "步驟 {n} / 4"],
    "pf.sigT": ["On-chain ECDSA signature · r (64 hex) + s (64 hex)", "온체인 ECDSA 서명 · r (64 hex) + s (64 hex)", "オンチェーンの ECDSA 署名 · r（64 hex）+ s（64 hex）", "鏈上 ECDSA 簽名 · r（64 hex）+ s（64 hex）"],
    "pf.keyT": ["secp256k1 point Q = r⁻¹(s·R − z·G) · X (rows 0–1) ‖ Y (rows 2–3)", "secp256k1 점 Q = r⁻¹(s·R − z·G) · X (행 0–1) ‖ Y (행 2–3)", "secp256k1 の点 Q = r⁻¹(s·R − z·G) · X（行 0–1）‖ Y（行 2–3）", "secp256k1 點 Q = r⁻¹(s·R − z·G) · X（第 0–1 行）‖ Y（第 2–3 行）"],
    "pf.resolved": ["resolved", "확인됨", "解決済み", "已解出"],
    "pf.hashT": ["keccak-256(X‖Y) · 64 hex (last 40 highlighted)", "keccak-256(X‖Y) · 64 hex (마지막 40자 강조)", "keccak-256(X‖Y) · 64 hex（末尾 40 文字を強調）", "keccak-256(X‖Y) · 64 hex（最後 40 位突出顯示）"],
    "pf.matchT": ["address pasted vs. last 40 of keccak-256 ({n}/40 matched)", "붙여넣은 주소 vs. keccak-256 마지막 40자 ({n}/40 일치)", "貼り付けたアドレス vs. keccak-256 の末尾 40 文字（{n}/40 一致）", "所貼地址 vs. keccak-256 最後 40 位（{n}/40 吻合）"],
    "pf.scoreT": ["Exact printed score · computed only from facts on screen", "표시된 정확한 점수 · 화면의 사실만으로 계산", "表示どおりの正確なスコア · 画面上の事実だけから計算", "準確列出的分數 · 只根據畫面上的事實計算"],
    "pf.formula": ["40 public key (verified {m} match)\n+ {b} ETH value (log scale, cap 25 at 999 ETH)\n+ {c} time exposed (linear, cap 15 at 5 years)\n+ {d} multi-chain reach (2 per chain, cap 10)\n+ {e} contract control (not checked in this version)", "40 공개키 ({m} 일치 확인)\n+ {b} ETH 가치 (로그 척도, 999 ETH에서 상한 25)\n+ {c} 노출 기간 (선형, 5년에서 상한 15)\n+ {d} 멀티체인 도달 (체인당 2, 상한 10)\n+ {e} 컨트랙트 제어 (이 버전에서는 확인하지 않음)", "40 公開鍵（{m} 一致を確認）\n+ {b} ETH の価値（対数スケール、999 ETH で上限 25）\n+ {c} 露出期間（線形、5 年で上限 15）\n+ {d} マルチチェーン到達（1 チェーンにつき 2、上限 10）\n+ {e} コントラクト管理（このバージョンでは未確認）", "40 公鑰（已核實 {m} 吻合）\n+ {b} ETH 價值（對數尺度，999 ETH 時封頂 25）\n+ {c} 暴露時間（線性，5 年時封頂 15）\n+ {d} 多鏈覆蓋（每條鏈 2 分，封頂 10）\n+ {e} 合約控制（此版本未檢查）"],

    /* exhibits */
    "ex1.chip": ["{n} / 512 bits lit", "512비트 중 {n}개 점등", "512 ビット中 {n} 点灯", "512 位元中 {n} 個亮起"],
    "ex1.x": ["X starts", "X 시작", "X の先頭", "X 開頭"],
    "ex1.y": ["Y starts", "Y 시작", "Y の先頭", "Y 開頭"],
    "ex1.why": ["status", "상태", "状態", "狀態"],
    "ex1.from": ["rebuilt from", "재구성 출처", "再構築元", "重建自"],
    "ex2.chip": ["{n} / 40 match", "40자 중 {n}개 일치", "40 文字中 {n} 一致", "40 位中 {n} 位吻合"],
    "ex2.addr": ["address", "주소", "アドレス", "地址"],
    "ex2.result": ["result", "결과", "結果", "結果"],
    "ex2.yes": ["All 40 match. The key belongs to this address.", "40자 모두 일치. 이 주소의 키입니다.", "40 文字すべて一致。この鍵はこのアドレスのものです。", "40 位全部吻合。這把公鑰屬於這個地址。"],
    "ex2.no": ["No match. Nothing is claimed.", "불일치. 아무것도 주장하지 않습니다.", "不一致。何も主張しません。", "不吻合。不作任何結論。"],
    "ex3.chip": ["{n} months", "{n}개월", "{n} か月", "{n} 個月"],
    "ex3.first": ["first signed", "첫 서명", "最初の署名", "首次簽名"],
    "ex3.points": ["time points", "시간 점수", "期間のポイント", "時間分數"],
    "ex3.undated": ["This scan has no dated signature, so there is no timeline to draw.", "이 스캔에는 날짜가 있는 서명이 없어 그릴 타임라인이 없습니다.", "このスキャンには日付のある署名がないため、描くタイムラインがありません。", "這次掃描沒有附日期的簽名，因此沒有時間線可繪。"],
    "ex4.notScored": ["not scored", "점수 없음", "採点なし", "不計分"],
    "ex4.status": ["status", "상태", "状態", "狀態"],
    "ex4.notScoredWhy": ["This result is not scored: a contract, or a key that did not match.", "이 결과에는 점수가 없습니다. 컨트랙트이거나, 일치하지 않은 키입니다.", "この結果は採点しません。コントラクト、または一致しなかった鍵です。", "此結果不計分：屬合約，或公鑰不吻合。"],
    "ex4.key": ["public key", "공개키", "公開鍵", "公鑰"],
    "ex4.value": ["value", "가치", "価値", "價值"],
    "ex4.time": ["time", "시간", "期間", "時間"],
    "ex4.reach": ["reach", "도달 범위", "到達範囲", "覆蓋範圍"],
    "ex4.controls": ["controls", "제어", "管理", "控制"],
    "ex5.key": ["key recovery", "키 복원", "鍵の復元", "還原公鑰"],
    "ex5.nonce": ["nonce reach", "nonce 도달", "nonce 到達", "nonce 覆蓋"],
    "ex5.chip": ["{n} of {of} signed", "{of}개 중 {n}개 서명", "{of} 中 {n} で署名", "{of} 條中 {n} 條已簽名"],
    "ex5.points": ["reach points", "도달 점수", "到達ポイント", "覆蓋分數"],
    "ex5.rule": ["rule", "규칙", "ルール", "規則"],
    "ex5.ruleD": ["2 points per chain with a signature, capped at 10", "서명이 있는 체인당 2점, 최대 10점", "署名のあるチェーンごとに 2 ポイント、上限 10", "每條有簽名的鏈得 2 分，上限 10 分"],
    "ex6.await": ["awaiting a scan with a first signed block", "첫 서명 블록이 있는 스캔 대기 중", "最初の署名ブロックを持つスキャンを待っています", "等待附有首個簽名區塊的掃描"],
    "ex6.probe": ["probe", "탐색", "探索", "探測"],
    "ex6.found": ["first signed block {block}", "첫 서명 블록 {block}", "最初の署名ブロック {block}", "首個簽名區塊 {block}"],
    "seq.you": ["You · wallet offline", "사용자 · 지갑 오프라인", "あなた · ウォレットはオフライン", "你 · 錢包離線"],
    "seq.browser": ["Browser · REVEALD", "브라우저 · REVEALD", "ブラウザ · REVEALD", "瀏覽器 · REVEALD"],
    "seq.chain": ["Public chain", "공개 체인", "公開チェーン", "公開鏈"],
    "seq.wall": ["only a public 0x address crosses · 0 signatures requested", "공개 0x 주소만 넘어감 · 요청 서명 0개", "越えるのは公開 0x アドレスだけ · 要求する署名 0", "只有公開 0x 地址越過 · 要求簽名 0 次"],
    "seq.m1": ["paste 0x address", "0x 주소 붙여넣기", "0x アドレスを貼り付け", "貼上 0x 地址"],
    "seq.m2": ["read a signed tx (r, s, v)", "서명된 tx 읽기 (r, s, v)", "署名済み tx を読む（r, s, v）", "讀取已簽名交易（r, s, v）"],
    "seq.m3": ["public tx returned", "공개 tx 반환", "公開 tx が返る", "傳回公開交易"],
    "seq.m4": ["recover Q = r⁻¹(sR − zG)", "Q = r⁻¹(sR − zG) 복원", "Q = r⁻¹(sR − zG) を復元", "還原 Q = r⁻¹(sR − zG)"],
    "seq.m5": ["keccak-256(Q) last 40 = address", "keccak-256(Q) 마지막 40자 = 주소", "keccak-256(Q) の末尾 40 文字 = アドレス", "keccak-256(Q) 最後 40 位 = 地址"],
    "lg.active": ["{n} official address(es) active from config", "설정에서 공식 주소 {n}개 활성", "設定から公式アドレス {n} 件が有効", "設定中有 {n} 個官方地址生效"],
    "lg.masked": ["official address · 40 characters · masked until launch", "공식 주소 · 40자 · 출시 전까지 마스킹", "公式アドレス · 40 文字 · ローンチまでマスク", "官方地址 · 40 個字元 · 推出前保持遮蔽"],

    /* pointer inspector (real byte / bit / month / point under the cursor) */
    "tip.portrait": ["{half} · byte {byte} = {hex} · bit {bit} = {v}", "{half} · 바이트 {byte} = {hex} · 비트 {bit} = {v}", "{half} · バイト {byte} = {hex} · ビット {bit} = {v}", "{half} · 字節 {byte} = {hex} · 位元 {bit} = {v}"],
    "tip.hashHead": ["hash hex {n} = {h} · not part of the address", "해시 {n}번째 hex = {h} · 주소에 포함되지 않음", "ハッシュの {n} 桁目 = {h} · アドレスには含まれない", "雜湊第 {n} 位 = {h} · 不屬於地址"],
    "tip.colMatch": ["hash hex {n} = {h} · address hex {k} = {a} · match", "해시 {n}번째 = {h} · 주소 {k}번째 = {a} · 일치", "ハッシュ {n} 桁目 = {h} · アドレス {k} 桁目 = {a} · 一致", "雜湊第 {n} 位 = {h} · 地址第 {k} 位 = {a} · 吻合"],
    "tip.colMiss": ["hash hex {n} = {h} · address hex {k} = {a} · no match", "해시 {n}번째 = {h} · 주소 {k}번째 = {a} · 불일치", "ハッシュ {n} 桁目 = {h} · アドレス {k} 桁目 = {a} · 不一致", "雜湊第 {n} 位 = {h} · 地址第 {k} 位 = {a} · 不吻合"],
    "tip.monthPts": ["{ym} · month {n} · earns time points", "{ym} · {n}개월째 · 시간 점수 적립", "{ym} · {n} か月目 · 期間ポイント加算", "{ym} · 第 {n} 個月 · 計入時間分數"],
    "tip.monthCap": ["{ym} · month {n} · still exposed, cap reached", "{ym} · {n}개월째 · 여전히 노출, 상한 도달", "{ym} · {n} か月目 · 露出継続、上限到達", "{ym} · 第 {n} 個月 · 仍然暴露，已達上限"],
    "tip.point": ["point {n} · {part}", "{n}번째 점 · {part}", "{n} ポイント目 · {part}", "第 {n} 分 · {part}"],
    "tip.pointEmpty": ["point {n} · not earned (score {t})", "{n}번째 점 · 미획득 (점수 {t})", "{n} ポイント目 · 未獲得（スコア {t}）", "第 {n} 分 · 未取得（分數 {t}）"],

    /* hero scene annotations */
    "hs.orb": ["fault-tolerant quantum computer · not built yet", "내결함성 양자 컴퓨터 · 아직 존재하지 않음", "誤り耐性量子コンピュータ · まだ存在しない", "容錯量子電腦 · 尚未建成"],
    "hs.keyMasked": ["your public key · masked until you scan", "당신의 공개키 · 스캔 전까지 가려짐", "あなたの公開鍵 · スキャンまでマスク", "你的公鑰 · 掃描前保持遮蔽"],
    "hs.keySample": ["SIMULATION · sample key · teeth = first 16 bytes · tx {tx}", "시뮬레이션 · 샘플 키 · 톱니 = 처음 16바이트 · tx {tx}", "シミュレーション · サンプル鍵 · 歯 = 先頭 16 バイト · tx {tx}", "模擬 · 樣本公鑰 · 鑰齒 = 首 16 字節 · tx {tx}"],
    "hs.keyLive": ["your public key · teeth = first 16 bytes · rebuilt from tx {tx}", "당신의 공개키 · 톱니 = 처음 16바이트 · tx {tx}에서 재구성", "あなたの公開鍵 · 歯 = 先頭 16 バイト · tx {tx} から再構築", "你的公鑰 · 鑰齒 = 首 16 字節 · 從交易 {tx} 重建"],
    "hs.keyClean": ["no signature found · nothing to draw, nothing rises", "서명 없음 · 그릴 것도, 떠오를 것도 없음", "署名なし · 描くものも、浮かぶものもない", "未發現簽名 · 沒有可畫的，也沒有東西升起"],
    "hs.keyContract": ["contract · no key of its own", "컨트랙트 · 자체 키 없음", "コントラクト · 独自の鍵なし", "合約 · 本身沒有公鑰"],
    "hs.keyNoProof": ["signature found · key not drawn in this version", "서명 발견 · 이 버전에서는 키를 그리지 않음", "署名あり · このバージョンでは鍵を描画せず", "發現簽名 · 此版本未繪出公鑰"],
    "hs.bits": ["public key hex rising · density = score {n}/100 · readable by anyone, usable by no computer today", "떠오르는 공개키 hex · 밀도 = 점수 {n}/100 · 누구나 읽을 수 있지만 오늘날 어떤 컴퓨터도 쓸 수 없음", "浮かぶ公開鍵の hex · 密度 = スコア {n}/100 · 誰でも読めるが、今日のどのコンピュータも使えない", "升起的公鑰 hex · 密度 = 分數 {n}/100 · 人人可讀，今天沒有電腦能用"],
    "hs.pause": ["Pause scene", "장면 일시정지", "シーンを一時停止", "暫停場景"],
    "hs.resume": ["Play scene", "장면 재생", "シーンを再生", "播放場景"],

    /* result actions */
    "act.link": ["Copy link to this scan", "이 스캔 링크 복사", "このスキャンのリンクをコピー", "複製這次掃描的連結"],
    "act.json": ["Download result JSON", "결과 JSON 다운로드", "結果の JSON をダウンロード", "下載結果 JSON"],
    "act.tx": ["Signed tx on explorer ↗", "익스플로러에서 서명된 tx ↗", "エクスプローラーで署名済み tx ↗", "在區塊瀏覽器查看已簽名交易 ↗"],
    "act.addr": ["Address on Etherscan ↗", "Etherscan에서 주소 보기 ↗", "Etherscan でアドレスを見る ↗", "在 Etherscan 查看地址 ↗"],
    "btn.venue": ["Open venue ↗", "거래처 열기 ↗", "取引所を開く ↗", "打開交易平台 ↗"],

    /* maintenance */
    "mt.k": ["Maintenance", "점검 중", "メンテナンス中", "維護中"],
    "mt.h": ["REVEALD is down for maintenance.", "REVEALD는 점검 중입니다.", "REVEALD はメンテナンス中です。", "REVEALD 正在維護。"],
    "mt.p": ["The scanner is paused for a short while. Nothing you scanned is stored, so there is nothing to lose. Check back soon.", "스캐너가 잠시 멈춰 있습니다. 스캔한 내용은 저장되지 않으므로 잃을 것이 없습니다. 곧 다시 확인해 주세요.", "スキャナーは少しの間停止しています。スキャンした内容は保存されないため、失われるものはありません。しばらくしてからお越しください。", "掃描器暫停一會兒。你掃描過的內容不會被儲存，所以不會有任何損失。請稍後再來。"],
    "mt.safeK": ["Stay safe meanwhile", "그동안 안전하게", "その間の注意", "期間請注意安全"],
    "mt.safeD": ["REVEALD never asks you to connect a wallet or sign anything. Anyone who does is not us.", "REVEALD는 지갑 연결이나 서명을 절대 요청하지 않습니다. 그런 요청을 하는 곳은 우리가 아닙니다.", "REVEALD がウォレット接続や署名を求めることは決してありません。求めてくる相手は私たちではありません。", "REVEALD 從不要求你連接錢包或簽署任何東西。這樣要求的都不是我們。"],

    /* development ribbon */
    "dev.k": ["Development", "개발 중", "開発中", "開發中"],
    "dev.p": ["This site is still being built. Scans work, but things may change without notice.", "이 사이트는 아직 만드는 중입니다. 스캔은 작동하지만 예고 없이 바뀔 수 있습니다.", "このサイトはまだ制作中です。スキャンは動作しますが、予告なく変更されることがあります。", "本網站仍在建置中。掃描可以使用，但內容可能隨時變更，恕不另行通知。"],

    /* docs page */
    "d.selfFail": ["This browser could not run the check, so the worked example is not filled in.", "이 브라우저에서는 검사를 실행할 수 없어 예제를 채우지 않았습니다.", "このブラウザでは検査を実行できないため、実例は埋められていません。", "這個瀏覽器未能執行檢查，因此未有填入示例。"],
    "d.selfFailT": ["self-test failed", "자체 테스트 실패", "セルフテスト失敗", "自我測試失敗"],
    "d.match": ["Match (40/40). Computed locally in {dt} ms.", "일치 (40/40). 로컬에서 {dt} ms에 계산했습니다.", "一致（40/40）。ローカルで {dt} ms で計算しました。", "吻合（40/40）。於本機以 {dt} ms 計算完成。"],
    "d.noMatch": ["No match. Nothing is claimed.", "불일치. 아무것도 주장하지 않습니다.", "不一致。何も主張しません。", "不吻合。不作任何結論。"],
    "d.timing": ["verified locally · {dt} ms", "로컬 검증 · {dt} ms", "ローカルで検証 · {dt} ms", "本機驗證 · {dt} ms"],
    "d.err": ["The worked example could not be computed in this browser.", "이 브라우저에서는 예제를 계산할 수 없습니다.", "このブラウザでは実例を計算できません。", "這個瀏覽器未能計算示例。"],
    "d.errT": ["error", "오류", "エラー", "錯誤"],
    "d.legacy": ["legacy tx", "레거시 tx", "レガシー tx", "舊式交易"],
    "d.ready": ["ready", "준비", "準備完了", "就緒"],
    "d.portrait": ["{n} / 512 bits lit · computed in your browser from the sample transaction", "512비트 중 {n}개 점등 · 샘플 트랜잭션에서 브라우저가 계산", "512 ビット中 {n} 点灯 · サンプルのトランザクションからブラウザで計算", "512 位元中 {n} 個亮起 · 由瀏覽器根據樣本交易計算"],
    "btn.copySnippet": ["Copy snippet", "코드 복사", "スニペットをコピー", "複製程式碼"],
    "btn.selectText": ["Select text", "텍스트 선택", "テキストを選択", "選取文字"],
  };

  function t(k, v) {
    const e = D[k];
    let s = e ? e[IDX[lang]] || e[0] : k;
    if (v) s = s.replace(/\{(\w+)\}/g, (m, n) => (v[n] != null ? v[n] : m));
    return s;
  }

  /* ---------- static copy, translated by English source ---------- */
  const norm = (s) => String(s).replace(/\s+/g, " ").trim();
  let SMAP = null;
  function smap() {
    if (!SMAP) {
      SMAP = new Map();
      (window.RI18N_S || []).forEach((a) => SMAP.set(norm(a[0]), a));
    }
    return SMAP;
  }
  const HAS_WORD = /[A-Za-z]{2,}/;
  const ATTRS = ["placeholder", "aria-label", "title"];
  const nodes = [];
  const attrNodes = [];

  function scan(root) {
    const kids = root.children;
    for (let i = 0; i < kids.length; i++) {
      const el = kids[i];
      const tag = el.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "CANVAS" || tag === "svg") continue;
      if (el.hasAttribute("data-noi18n") || el.hasAttribute("data-dyn")) continue;
      ATTRS.forEach((a) => {
        const v = el.getAttribute(a);
        if (v && HAS_WORD.test(v)) attrNodes.push({ el, a, src: norm(v) });
      });
      let direct = false;
      for (let n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && HAS_WORD.test(n.nodeValue)) {
          direct = true;
          break;
        }
      }
      if (direct) nodes.push({ el, src: norm(el.innerHTML) });
      else scan(el);
    }
  }

  function tr(src) {
    if (lang === "en") return src;
    const row = smap().get(src);
    return row && row[IDX[lang]] ? row[IDX[lang]] : src;
  }

  const meta = { title: "", desc: "" };
  function apply() {
    document.documentElement.lang = HTML_LANG[lang];
    nodes.forEach((n) => {
      const want = tr(n.src);
      if (n.cur !== want) {
        n.el.innerHTML = want;
        n.cur = want;
      }
    });
    attrNodes.forEach((n) => n.el.setAttribute(n.a, tr(n.src)));
    if (meta.title) document.title = tr(meta.title);
    const md = document.querySelector('meta[name="description"]');
    if (md && meta.desc) md.setAttribute("content", tr(meta.desc));
    document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    const cur = document.getElementById("langCur");
    if (cur) cur.textContent = SHORT[lang];
  }

  function setLang(l) {
    if (IDX[l] == null || l === lang) return;
    lang = l;
    try {
      localStorage.setItem("reveald-lang", l);
    } catch (e) {}
    try {
      const u = new URL(location.href);
      if (u.searchParams.has("lang")) {
        u.searchParams.set("lang", l);
        history.replaceState(null, "", u);
      }
    } catch (e) {}
    apply();
    window.dispatchEvent(new CustomEvent("reveald:lang", { detail: { lang } }));
    swapAnim();
  }

  /* Language change as a re-read of the page: one dotted scan line travels down the viewport
     and each visible block of copy resolves as the line passes it. Skipped in still mode. */
  function motionStill() {
    let pref = null;
    try {
      pref = localStorage.getItem("reveald-motion");
    } catch (e) {}
    return pref ? pref === "still" : matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  let swapTimer = 0;
  function swapAnim() {
    if (motionStill()) return;
    const vh = window.innerHeight;
    const DUR = 620;
    let line = document.getElementById("langSweep");
    if (!line) {
      line = document.createElement("div");
      line.id = "langSweep";
      line.className = "lang-sweep";
      line.setAttribute("aria-hidden", "true");
      document.body.appendChild(line);
    }
    line.classList.remove("run");
    void line.offsetWidth;
    line.classList.add("run");
    const targets = nodes.map((n) => n.el).concat(Array.from(document.querySelectorAll("[data-dyn]")));
    const seen = new Set();
    targets.forEach((el) => {
      if (seen.has(el) || !el.isConnected) return;
      seen.add(el);
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh || r.height === 0) return;
      el.style.setProperty("--ld", Math.round(Math.max(0, Math.min(1, r.top / vh)) * DUR) + "ms");
      el.classList.remove("i18n-in");
      void el.offsetWidth;
      el.classList.add("i18n-in");
    });
    clearTimeout(swapTimer);
    swapTimer = setTimeout(() => {
      document.querySelectorAll(".i18n-in").forEach((el) => el.classList.remove("i18n-in"));
      line.classList.remove("run");
    }, DUR + 700);
  }

  function missing() {
    if (lang === "en") return [];
    const out = [];
    nodes.forEach((n) => {
      const row = smap().get(n.src);
      if (!row || !row[IDX[lang]]) out.push(n.src);
    });
    attrNodes.forEach((n) => {
      const row = smap().get(n.src);
      if (!row || !row[IDX[lang]]) out.push(n.src);
    });
    if (meta.title && !(smap().get(meta.title) || [])[IDX[lang]]) out.push(meta.title);
    return Array.from(new Set(out));
  }

  /* Language popup: a native <dialog> (focus trap + Escape for free). Choosing a language
     closes it and runs the re-read sweep; backdrop click or × closes without changes. */
  function wire() {
    const dlg = document.getElementById("langDialog"),
      btn = document.getElementById("langBtn"),
      x = document.getElementById("langClose");
    const close = () => {
      if (dlg && dlg.open) dlg.close();
    };
    if (btn && dlg && typeof dlg.showModal === "function")
      btn.addEventListener("click", () => {
        dlg.showModal();
        const cur = dlg.querySelector('[aria-pressed="true"]');
        if (cur) cur.focus();
      });
    if (x) x.addEventListener("click", close);
    if (dlg) {
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) close();
      });
      dlg.addEventListener("close", () => btn && btn.focus());
    }
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-lang]");
      if (!b) return;
      close();
      setLang(b.dataset.lang);
    });
  }

  function init() {
    meta.title = norm(document.title);
    const md = document.querySelector('meta[name="description"]');
    meta.desc = md ? norm(md.getAttribute("content") || "") : "";
    scan(document.body);
    wire();
    apply();
  }

  window.RI18N = {
    t,
    setLang,
    missing,
    get lang() {
      return lang;
    },
    langs: LANGS,
    has: (k) => !!D[k],
    keys: () => Object.keys(D),
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

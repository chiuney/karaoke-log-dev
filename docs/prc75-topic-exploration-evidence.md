# PR #75 / UNI-18 — Topic探索根拠の引き継ぎ

基準HEAD: `67962e76d8d536225d8b070bbc26480f2f4b5eed`。対象: A-11/A-12 連携。
隔離候補評価専用。既存のTopic探索・除外・登録条件、API回数上限、認可、正式評価基準を変更しない。

## 担当A向け契約

- `createPracticeVideoClient(...,{diagnosticOnly:true}).lookup(recordId,{recordingSearch:true,expectedSong:{id,title,artist}})`。
  expectedSong は認可済みRPCの楽曲文脈。HTTPボディには追加しない。
- `searchDiagnostics[].channelId` は正規形UC IDまたはnull。
- `topicExplorationEvidence[]` は詳細メタデータで再照合済みのTopicレビュー候補に限る。
  - `source: "bilingual_topic_search"`, `mode: "comparison_only"`, `identityVerified: false`
  - `song: {id,title,artist}`、`videoId`、`channelId`、正規化済み `alias`
  - `searchStatus: "first_page_review" | "review_only"`
  - `seed: {videoId,title,channelTitle,channelId}`: 初回探索でexactと分類された二言語表記元。
  - `witness: {videoId,title,channelTitle,channelId}`: 初回探索で観測されたTopicチャンネル所在根拠。別版を含み得るため音源根拠ではない。
- `runIsolatedEvaluation()` は `discovery.topicExplorationEvidence` と各レビュー候補の `results[].topicExplorationEvidence` に同じ根拠を返す。対象曲・ID・詳細・分類が一致しない場合、根拠を返さない。旧レスポンスも許容し、根拠なしとして扱う。
- 本情報を verifiedChannels、reviewedVideoEvidence、artistAliases、音源種別、製品選定許可へ転用しない。評価結果と選定条件は従来のまま。
- 生の動画説明文、歌詞本文、認証情報は根拠に含めない。追加検索なし。

## 検証

合成データ: 探索1/2回、レビュー維持、詳細変化・取得失敗、異なる対象曲・動画・チャンネル・表記・分類・重複・不正モードの棄却、通常経路非露出、既存評価結果不変。
実曲精度、公開配信、実機動作、正式評価は別工程。本番反映・マージなし。

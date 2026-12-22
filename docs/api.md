# API
## Edge
owner-dashboard: JWT検証有効、本人のlist_my_recordsを最大500件ずつ取得。guest-dashboard: JWT検証無効、UUIDv4共有トークンを検証、service_role専用read_shared_analysis_inputを使用。POST/OPTIONS、ゲスト不正400、非公開403、無効404、内部500、キャッシュ禁止。
## ゲスト返却契約（guest-projection.js）
変更案（未デプロイ）: projectionVersion:3 は home.all（曲・アーティスト・回数・最高・平均）、home.stable（曲・アーティスト・回数・直近最低/最高/平均・範囲）、songs（曲情報・時系列得点・分析件数/ラベル・項目名/配点/現在値/傾向/参考比較）だけを返却。日付・履歴ID・個別テクニック・練習ポイント・成長情報・非表示履歴は返さない。採点対象1件なら現在値は個別採点項目と一致する。得点の並び順は既存の推移・選択順を維持する。内部集計入力には日付等がある。
旧キャッシュ済みクライアントの growth.map 互換用に version:3 未指定の場合にだけ home.growth:[] を返す（データなし）。新クライアントは旧APIレスポンスでも動作する。
## RPC分類
- 現行画面利用: get_my_profile, list_my_records, set_record_visibility, get_my_share, set_my_display_name, set_my_share_state, issue_invite, redeem_invite, list_invitations（管理者権限確認）, issue_import_token, check_import_hashes, receive_bookmarklet, get_import_status, process_import_chunk, resolve_import_item, account_deletion_eligibility, begin_account_deletion, verify_account_deletion（再認証確認）, confirm_account_deletion, account_deletion_status, recover_account_deletion。
- DB機能・画面利用未確認: correct_record, correct_scoring_detail, get_dashboard_records, list_members, get_scoring_detail（主要画面からの直接呼び出し未確認。採点詳細は本人向けダッシュボード取得データに含まれる）, revoke_member, restore_member, revoke_invite, revoke_import_token, start_import, get_my_imports, retry_import, cancel_import。
- 互換/旧: manage_my_share, update_my_profile（実行可能、旧manage_my_shareの絵文字拒否差異はU03）。開発用dev_*はauthenticated実行権限残存。list_public_users, request_account_deletionは一般利用者実行不可。
- 匿名実行可能: account_deletion_status, check_import_hashes, receive_bookmarklet。各トークン・状態検証が必要。
## 主要引数
list_my_records(after_no bigint,page_size integer)、set_record_visibility(rid uuid,visible boolean,expected_version integer)、set_my_share_state(p boolean,rotate boolean)、set_my_display_name(n text)、check_import_hashes(t text,hashes text[])、receive_bookmarklet(t text,request uuid,payload jsonb)、process_import_chunk(bid uuid,chunk_size integer)、resolve_import_item(iid uuid,decision text,match_id uuid)。
照合は有効トークン・会員資格、1〜500件のSHA256、完了バッチのinserted/updated/duplicateの一意一致。送信最大500件。登録時は別途重複判定、曖昧一致は確認待ち。削除はbegin→再認証→最終確認→confirm、認証5分、status/recoverで未完了要求を確認・復旧。完了後復元不可。全引数・返却型は実環境関数定義を参照し、未確認を推測しない。

# API
## Edge Functions
owner-dashboard: JWT検証有効、本人のlist_my_recordsを最大500件ずつ取得。guest-dashboard: JWT検証無効、UUIDv4共有トークンを検証しサーバー専用read_shared_analysis_inputを使用。POST/OPTIONS。ゲストは不正400、非公開403、無効404、内部エラー500。キャッシュ禁止。
## 主要RPC（実環境で存在確認）
- 本人: get_my_profile, list_my_records, get_scoring_detail, set_record_visibility
- 共有: get_my_share, set_my_display_name, set_my_share_state
- 招待・会員: issue_invite, redeem_invite, revoke_invite, list_invitations, list_members, revoke_member, restore_member
- 取り込み: issue_import_token, revoke_import_token, check_import_hashes, receive_bookmarklet, start_import, process_import_chunk, get_import_status, get_my_imports, resolve_import_item, retry_import, cancel_import
- 削除: account_deletion_eligibility, begin_account_deletion, verify_account_deletion, confirm_account_deletion, account_deletion_status, recover_account_deletion
- DBに存在するが画面利用未確認: correct_record, correct_scoring_detail
- 旧API: list_public_users, request_account_deletion（一般利用者実行不可）
check_import_hashesは有効トークンと会員資格を確認し1〜500件のSHA256を照合。完了バッチの登録・更新・重複済みデータを対象とする。全RPCの引数・返却型・エラー一覧は未完成。

## 確認済み引数
| RPC | 引数 |
|---|---|
| list_my_records | after_no bigint, page_size integer |
| get_dashboard_records | target uuid, after_no bigint, page_size integer |
| set_record_visibility | rid uuid, visible boolean, expected_version integer |
| set_my_share_state | p boolean, rotate boolean |
| set_my_display_name | n text |
| check_import_hashes | t text, hashes text[] |
| receive_bookmarklet | t text, request uuid, payload jsonb |
| process_import_chunk | bid uuid, chunk_size integer |
| resolve_import_item | iid uuid, decision text, match_id uuid |

匿名実行可能な公開RPCはaccount_deletion_status、check_import_hashes、receive_bookmarklet。実行権限と操作成功は別であり、各認証・トークン検証が必要。read_shared_analysis_inputは一般利用者に実行権限なし。

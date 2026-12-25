# Database Schema

## Phase 02 Tables

- `users`: `id`, `username` (unique), `email`, `avatar_url`, `created_at`
- `github_accounts`: `id`, `user_id` (FK `users.id`), `github_user_id` (unique), `github_login`, `encrypted_access_token` (Fernet-encrypted), `scope`, `updated_at`
- `repositories`: `id`, `owner_user_id` (FK `users.id`, nullable for public repos), `github_repo_id`, `owner`, `name`, `full_name`, `description`, `html_url`, `default_branch`, `selected_branch`, `primary_language`, `is_private`, `stars_count`, `forks_count`, `open_issues_count`, `indexing_status`, `created_at`, `updated_at`
- `repository_branches`: `id`, `repository_id` (FK `repositories.id`), `name`, `commit_sha`, `is_protected`

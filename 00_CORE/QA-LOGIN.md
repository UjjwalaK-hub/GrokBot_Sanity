# QA-LOGIN: Login Routine (reads the ENV file)

**Input:** `env` (`preprod` | `prod`) → loads `01_ENV/ENV-<ENV>.yaml`.
**Output:** a signed-in browser session at the app's post-login page, plus `auth_result` (`OK` | `BLOCKED` with reason).
**Never** type credentials that aren't from the env var or vault key named in the ENV file. **Never** log, echo or screenshot a password or MFA code.

---

## 1. Inputs read from the ENV file

| Key | Use |
|---|---|
| `base_url`, `allowed_hosts` | Where to start; host checks (guard G3) |
| `auth.method` | Pre-prod is `email_password` (confirmed 2026-12-06, no MFA for the test account). Prod stays `microsoft_sso` until its login path is confirmed. |
| `auth.sso_button_text` | Button to click, e.g. "Sign in with Microsoft" |
| `auth.sso_host` | Expected SSO host, `login.microsoftonline.com` |
| `auth.username_env`, `auth.password_env` | **Names** of the env vars / vault keys holding credentials |
| `auth.totp_secret_env` | Optional TOTP seed env var for automated MFA (empty means a human must do MFA) |
| `auth.storage_state_path`, `auth.session_max_age_hours` | Session reuse |
| `auth.login_page.*` | Pre-prod: heading "Sign in to your account", email label "Email address", button "Sign in". Prod values are still placeholders. |
| `auth.post_login_url_pattern`, `auth.post_login_marker` | How to tell login worked |
| `timeouts_ms.sso_redirect` | Max wait for the SSO round trip |

## 2. Routine

```
STEP 0  Guards: run PRE-RUN guards (G1, G3 on base_url, G4 creds prefix, G8 env vars present).
STEP 1  Session reuse:
          if storage_state_path exists AND age < session_max_age_hours:
              load it (Playwright: browser.newContext({ storageState }))
              open base_url
              if signed-in check (STEP 6) passes → auth_result=OK (reused) → DONE
              else delete the stale state and continue
STEP 2  Open base_url. Confirm the login page: heading "Sign in to your account"
        and the button auth.sso_button_text are visible. If the app is already signed in, go to STEP 6.
        If the page doesn't load (DNS, 5xx, timeout) → BLOCKED, reason ENV-DOWN, severity S1.
STEP 3  Click auth.sso_button_text ("Sign in with Microsoft").
        Wait for navigation to auth.sso_host (login.microsoftonline.com) within timeouts_ms.sso_redirect.
        Guard G3: the SSO host must be in allowed_hosts.
STEP 4  On the Microsoft pages (handle each if it appears; the order may vary):
          a. "Pick an account": choose the tile matching the username if present, else "Use another account".
          b. Email field (input[name="loginfmt"] / type=email): type the value of $<username_env>; click "Next".
          c. Password field (input[name="passwd"] / type=password): type the value of $<password_env>; click "Sign in".
          d. "Stay signed in?" (KMSI): click "Yes" (keeps the session for reuse). This is the only "Yes" allowed.
          e. MFA / passkey / Authenticator number-match / SMS / "Approve sign-in request" / Conditional Access:
               if totp_secret_env is set AND the prompt is a TOTP code field → generate and type the code (never log it)
               else → STOP (see §3)
          f. Error text such as "Your account or password is incorrect", "account locked",
             "You don't have access", AADSTS error codes → BLOCKED, reason AUTH-FAILED, S1, screenshot (password masked).
STEP 5  Wait for the redirect back to base_url host (guard G3 on every hop).
STEP 6  Signed-in check: URL matches post_login_url_pattern (if set) AND the signed-in marker is visible.
        Pre-prod marker is the button "User menu" (getByRole). Its visible text is initials, so getByText does not match.
        Pre-prod pattern is the admin home (`/`) after "Admin portal". The app chooser stays on `/login` and is not signed in.
        Wait for the User menu button. The chooser may still be visible for a moment. Do not sleep.
        The Facilitator app landing route is not confirmed, so that role stops before leaving the chooser.
        Check for 401/403 on the first app API calls → S1 if present.
STEP 7  Save the session: write storageState to auth.storage_state_path (git-ignored, never committed or zipped).
STEP 8  Guard G4 env cross-check. Screenshot "post-login". auth_result=OK.
```

**Email/password:** use it when the ENV `auth.method` is `email_password` (pre-prod). Type `$<username_env>` into the textbox labelled "Email address", `$<password_env>` into the textbox labelled "Password", then click "Sign in". The URL stays on `/login` and shows "Choose your app". Admin clicks "Admin portal". Then go to STEP 6. Don't switch methods on your own.

## 3. MFA / passkey stop rule ("needs a human")

If Microsoft asks for anything a script can't do safely (passkey, Windows Hello, Authenticator push or number match, SMS or phone call, FIDO key, "verify your identity", Conditional Access device compliance, consent prompts):

1. **Stop.** Don't guess, don't retry in a loop, don't pick other methods on your own.
2. Screenshot the prompt (no codes visible).
3. Set `auth_result = BLOCKED`, `reason_code = MFA-REQUIRED`.
4. **AI run:** ask the requester to finish MFA on the agent's browser, then continue from STEP 5 and save the session (STEP 7) so later runs reuse it.
   **CI / Playwright run:** fail fast with the message `MFA required: run "npm run auth:<env>" headed locally to refresh .auth/<env>.storageState.json`, and mark all suites BLOCKED.
5. Never accept an "Approve sign-in" prompt on the user's behalf.

## 4. Session reuse (Playwright storageState per env)

- One file per env: `.auth/preprod.storageState.json`, `.auth/prod.storageState.json`. **Never share** a state between envs (G4).
- Playwright: a `setup` project runs this routine once (`auth.setup.ts`) and every other project uses `use: { storageState: env.auth.storage_state_path }`.
- `.auth/` must be in `.gitignore` and excluded from zips and artifacts. Treat the files as secrets.
- If a scenario hits the login page or a 401 mid-run: re-run the routine once. If it fails again, the scenario is BLOCKED (`AUTH-EXPIRED`).

## 5. Logout (used by PRD-001 and at the end of a run when required)

Open the "User menu" button, then the "Sign out" button (confirmed on pre-prod 2026-12-06). How a session expires on its own is still unconfirmed. Logout **invalidates the saved storageState**, so delete the file afterwards, or log out last in the run.

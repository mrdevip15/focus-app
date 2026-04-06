use rand::Rng;
use sha2::{Digest, Sha256};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use tauri_plugin_shell::ShellExt;
use reqwest::blocking::Client;

const SPOTIFY_CLIENT_ID: &str = "dfeac2a2c9de40768242b991f7a4e967";
// Use unencoded for registration/matching, but we'll encode it for the URL
const REDIRECT_URI: &str = "http://127.0.0.1:14201/callback";
const REDIRECT_URI_ENCODED: &str = "http%3A%2F%2F127.0.0.1%3A14201%2Fcallback";

#[tauri::command]
fn refresh_spotify_token(refresh_token: String) -> Result<serde_json::Value, String> {
    let refresh_str = refresh_token.clone();
    let json_val = std::thread::spawn(move || {
        let client = reqwest::blocking::Client::new();
        let body_str = format!("client_id={}&grant_type=refresh_token&refresh_token={}", SPOTIFY_CLIENT_ID, refresh_str);

        let res = client
            .post("https://accounts.spotify.com/api/token")
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body(body_str)
            .send()
            .map_err(|e| format!("Send error: {}", e))?;

        if res.status().is_success() {
            res.json::<serde_json::Value>().map_err(|e| format!("Parse error: {}", e))
        } else {
            Err(format!("HTTP error: {}", res.status()))
        }
    }).join()
      .unwrap()?;

    Ok(json_val)
}

#[tauri::command(async)]
fn login_spotify(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let mut rng = rand::rng();
    let verifier_bytes: [u8; 32] = rng.random();
    let verifier = URL_SAFE_NO_PAD.encode(verifier_bytes);

    let mut hasher = Sha256::new();
    hasher.update(verifier.as_bytes());
    let code_challenge = URL_SAFE_NO_PAD.encode(hasher.finalize());

    // START THE SERVER FIRST so it's ready when the redirect happens
    println!("Starting callback server on 127.0.0.1:14201...");
    let server = tiny_http::Server::http("127.0.0.1:14201").map_err(|e| {
        println!("CRITICAL: Failed to bind to 127.0.0.1:14201: {}", e);
        format!("Failed to start callback server: {}", e)
    })?;

    let auth_url = format!(
        "https://accounts.spotify.com/authorize?client_id={}&response_type=code&redirect_uri={}&code_challenge_method=S256&code_challenge={}&scope=user-read-playback-state%20user-modify-playback-state%20user-read-currently-playing",
        SPOTIFY_CLIENT_ID, REDIRECT_URI_ENCODED, code_challenge
    );

    println!("Opening Spotify login URL...");
    app.shell().open(&auth_url, None).map_err(|e| {
        println!("Error opening browser: {}", e);
        e.to_string()
    })?;

    println!("Waiting for Spotify callback...");
    
    // Increase robustness: handle multiple requests (favicon, etc.) until we get the code
    for request in server.incoming_requests() {
        let url = request.url().to_string();
        println!("Server received request: {}", url);

        if url.contains("/callback") && url.contains("code=") {
            let code = url.split("code=").nth(1).unwrap_or("")
                          .split("&").next().unwrap_or("");
            
            println!("Auth code received, exchanging for tokens...");
            let code_str = code.to_string();
            let verifier_str = verifier.clone();
            
            let res_result: Result<serde_json::Value, String> = std::thread::spawn(move || {
                let client = reqwest::blocking::Client::new();
                let body_str = format!("client_id={}&grant_type=authorization_code&code={}&redirect_uri={}&code_verifier={}", 
                    SPOTIFY_CLIENT_ID, code_str, REDIRECT_URI, verifier_str);

                let res = client
                    .post("https://accounts.spotify.com/api/token")
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .body(body_str)
                    .send()
                    .map_err(|e| e.to_string())?;

                if res.status().is_success() {
                    res.json::<serde_json::Value>().map_err(|e| e.to_string())
                } else {
                    let err_body: serde_json::Value = res.json().unwrap_or(serde_json::json!({"error_description": "Token exchange failed"}));
                    let error_msg = err_body.get("error_description")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Token exchange failed")
                        .to_string();
                    Err(error_msg)
                }
            }).join().unwrap();

            match res_result {
                Ok(response_body) => {
                    println!("SUCCESS: Token exchange complete.");
                    let html = "<html><body style='font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background: #09090b; color: #fff; margin: 0;'>
                        <div style='text-align: center; border: 1px solid rgba(255,255,255,0.1); padding: 3rem; border-radius: 2rem; background: #18181b; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);'>
                            <div style='background: #10b981; width: 64px; height: 64px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem;'>
                                <svg width='32' height='32' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><polyline points='20 6 9 17 4 12'></polyline></svg>
                            </div>
                            <h1 style='margin: 0 0 0.5rem; font-size: 2rem; font-weight: 800; letter-spacing: -0.025em;'>Connected!</h1>
                            <p style='color: #a1a1aa; margin: 0;'>Spotify linked successfully. Returning to app...</p>
                            <p style='color: #52525b; font-size: 0.75rem; margin-top: 2rem;'>You can close this tab.</p>
                        </div>
                        <script>setTimeout(() => window.close(), 3000);</script>
                    </body></html>";
                    let response = tiny_http::Response::from_string(html)
                        .with_header(tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html"[..]).unwrap());
                    let _ = request.respond(response);
                    
                    std::thread::sleep(std::time::Duration::from_millis(500));
                    return Ok(response_body);
                }
                Err(error_msg) => {
                    println!("ERROR: Token exchange failed: {}", error_msg);
                    
                    let html = format!("<html><body style='font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background: #09090b; color: #fff; margin: 0;'>
                        <div style='text-align: center; border: 1px solid rgba(255,255,255,0.1); padding: 3rem; border-radius: 2rem; background: #18181b;'>
                            <h1 style='color: #ef4444; margin: 0 0 1rem;'>Authentication Error</h1>
                            <p style='color: #a1a1aa;'>{}</p>
                            <button onclick='window.location.reload()' style='margin-top: 2rem; background: #fff; color: #000; border: none; padding: 0.75rem 1.5rem; border-radius: 0.75rem; font-weight: 600; cursor: pointer;'>Try Again</button>
                        </div>
                    </body></html>", error_msg);
                    let response = tiny_http::Response::from_string(html)
                        .with_header(tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html"[..]).unwrap());
                    let _ = request.respond(response);
                    return Err(error_msg);
                }
            }
        } else if url == "/favicon.ico" {
            let response = tiny_http::Response::empty(404);
            let _ = request.respond(response);
            // Don't return, keep waiting for the real callback
        } else {
            println!("Received unrelated request: {}, ignoring...", url);
            let response = tiny_http::Response::from_string("Waiting for Spotify...");
            let _ = request.respond(response);
            // Don't return, keep waiting for the real callback
        }
    }
    
    println!("CRITICAL: Server loop exited unexpectedly.");
    Err("Server closed before receiving callback".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![login_spotify, refresh_spotify_token])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

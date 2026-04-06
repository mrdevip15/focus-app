use rand::Rng;
use sha2::{Digest, Sha256};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use tauri_plugin_shell::ShellExt;
use reqwest::blocking::Client;

const SPOTIFY_CLIENT_ID: &str = "dfeac2a2c9de40768242b991f7a4e967";
const REDIRECT_URI: &str = "http://127.0.0.1:14201/callback";

#[tauri::command]
fn refresh_spotify_token(refresh_token: String) -> Result<serde_json::Value, String> {
    let client = Client::new();
    let body_str = format!("client_id={}&grant_type=refresh_token&refresh_token={}", SPOTIFY_CLIENT_ID, refresh_token);

    let res = client
        .post("https://accounts.spotify.com/api/token")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(body_str)
        .send()
        .map_err(|e: reqwest::Error| e.to_string())?;

    let json_val: serde_json::Value = res.json().map_err(|e: reqwest::Error| e.to_string())?;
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

    let auth_url = format!(
        "https://accounts.spotify.com/authorize?client_id={}&response_type=code&redirect_uri={}&code_challenge_method=S256&code_challenge={}&scope=user-read-playback-state%20user-modify-playback-state%20user-read-currently-playing",
        SPOTIFY_CLIENT_ID, REDIRECT_URI, code_challenge
    );

    app.shell().open(&auth_url, None).map_err(|e| e.to_string())?;

    let server = tiny_http::Server::http("127.0.0.1:14201").map_err(|e| e.to_string())?;
    
    // Block until we get a request
    for request in server.incoming_requests() {
        let url = request.url().to_string();
        if url.starts_with("/callback?code=") {
            let code = url.split("code=").nth(1).unwrap_or("").split("&").next().unwrap_or("");
            
            let client = Client::new();
            let body_str = format!("client_id={}&grant_type=authorization_code&code={}&redirect_uri={}&code_verifier={}", 
                SPOTIFY_CLIENT_ID, code, REDIRECT_URI, verifier);

            let res = client
                .post("https://accounts.spotify.com/api/token")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .body(body_str)
                .send()
                .map_err(|e: reqwest::Error| e.to_string())?;

            let response_body: serde_json::Value = res.json().map_err(|e: reqwest::Error| e.to_string())?;

            let response = tiny_http::Response::from_string("Success! You can close this window now and return to the app.");
            let _ = request.respond(response);
            
            return Ok(response_body);
        } else {
            let response = tiny_http::Response::from_string("Waiting for callback...");
            let _ = request.respond(response);
        }
    }
    
    Err("Server closed unexpectedly".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![login_spotify, refresh_spotify_token])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

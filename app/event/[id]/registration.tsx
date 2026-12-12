"use client";

import { useState, type FormEvent } from "react";
import styles from "./event.module.css";

type Pass = { status: "REGISTERED" | "WAITLISTED" | "CANCELLED"; qr: string | null };

export default function Registration({id,open}:{id:number;open:boolean}) {
  const [pass,setPass] = useState<Pass>();
  const [secret,setSecret] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function send(method:string, body:object) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/events/${id}/registrations`, {
        method, headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Request failed.");
      if (result.secret) setSecret(result.secret);
      setPass(result);
    } catch { setError("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }

  function register(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send("POST",Object.fromEntries(new FormData(e.currentTarget)));
  }

  return <>
    {pass && pass.status !== "CANCELLED" ? <>
      <h2>{pass.status === "WAITLISTED" ? "You’re on the waitlist" : "You’re registered"}</h2>
      {pass.qr ? <>
        <img className={styles.qr} src={pass.qr} alt="Signed ticket for admission" />
        <a href={pass.qr} download={`rospin-event-${id}.png`}>Download ticket ↓</a>
      </> : <p>{pass.status === "WAITLISTED" ? "As places open up, we’ll move people off the list in signup order. Check back here for your ticket." : "This ticket has expired."}</p>}
      <p>Save this private key to retrieve or cancel your reservation. No email will be sent.</p>
      <input aria-label="Private reservation key" value={secret} readOnly onFocus={e=>e.target.select()} />
      <button disabled={busy} onClick={()=>send("PATCH",{secret})}>Refresh status</button>
      {open && <button className={styles.secondary} disabled={busy} onClick={()=>{
        if (confirm("Cancel your place? This cannot be undone.")) void send("DELETE",{secret});
      }}>Cancel reservation</button>}
      <button className={styles.secondary} disabled={busy} onClick={()=>{setSecret("");setPass(undefined);setError("");}}>Close ticket</button>
    </> : <>
      {pass && <p role="status">Reservation cancelled.</p>}
      {open ? <form onSubmit={register}>
        <h2>Reserve your spot</h2>
        <p>If the workshop fills up, you’ll join the waitlist.</p>
        <label>Full name<input name="name" autoComplete="name" required maxLength={120}/></label>
        <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        <button disabled={busy}>Register →</button>
      </form> : <h2>Registration closed</h2>}
      <details>
        <summary>Retrieve a reservation</summary>
        <form onSubmit={e=>{e.preventDefault();void send("PATCH",{secret});}}>
          <label>Private reservation key<input required value={secret} onChange={e=>setSecret(e.target.value.trim())}/></label>
          <button disabled={busy}>View status</button>
        </form>
      </details>
    </>}
    {error && <p role="alert">{error}</p>}
  </>;
}

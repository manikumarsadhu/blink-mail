<script lang="ts"></script>

<article class="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Privacy Policy</h1>
    <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">SadhuGmail - Email. Instantly. Privately.</p>
  </div>

  <section class="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
    <h2 class="text-base font-semibold text-slate-900 dark:text-white">Open Mode vs. Private Access Token</h2>
    <p>
      In <strong class="text-slate-900 dark:text-white">Open mode (default)</strong>, any address can receive mail even before you open it, and anyone who knows or enters that address name can view its messages.
    </p>
    <p>
      When you enable <strong class="text-slate-900 dark:text-white">Private Access Token</strong>, the server generates a high-entropy secret token and stores only its cryptographic hash on the server. Nobody else can open or read that inbox without your token, which you can also copy to unlock the inbox on another browser or device.
    </p>
  </section>

  <section class="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
    <h2 class="text-base font-semibold text-slate-900 dark:text-white">Inbox Expiration &amp; Data Deletion</h2>
    <p>
      By default, every temporary inbox expires after <strong class="text-slate-900 dark:text-white">24 hours</strong>. You can also
      delete individual messages or your entire inbox at any time. Once an inbox expires or is
      deleted, an automated background cleanup service permanently removes its database records,
      raw MIME email files, and attachments from disk.
    </p>
  </section>

  <section class="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
    <h2 class="text-base font-semibold text-slate-900 dark:text-white">What Data Is Stored</h2>
    <ul class="list-disc space-y-1 pl-5">
      <li>Temporary email address, creation timestamp, expiration timestamp, privacy mode flag, and hashed access token.</li>
      <li>Incoming email metadata (sender, recipient, subject, timestamp), parsed bodies, and attachments while the inbox is active.</li>
      <li>Voluntary feedback or abuse reports submitted via the Contact page (topic, message, optional reply email, and timestamp).</li>
      <li>No user accounts, passwords, or personal profile data are collected.</li>
    </ul>
  </section>

  <section class="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
    <h2 class="text-base font-semibold text-slate-900 dark:text-white">Browser Storage &amp; Server Logs</h2>
    <p>
      Your active inbox metadata and access token are saved in your browser's <code class="font-mono text-xs text-slate-800 dark:text-slate-200">localStorage</code> so your session persists across tabs and page reloads until the inbox expires or is deleted.
    </p>
    <p>
      Server request logs record only the HTTP method, path, status code, and response duration for operational monitoring — request bodies, access tokens, and email contents are never logged.
    </p>
  </section>

  <section class="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
    <h2 class="text-base font-semibold text-slate-900 dark:text-white">What Not to Use Temporary Email For</h2>
    <p>
      Do not use SadhuGmail for banking, healthcare, government accounts, password recovery for
      critical services, or any communication you need to keep permanently. Temporary inboxes are
      ephemeral and cannot be recovered once expired or deleted.
    </p>
  </section>
</article>

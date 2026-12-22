<script lang="ts"></script>

<article class="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Privacy Policy</h1>
    <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">SadhuGmail - Email. Instantly. Privately.</p>
  </div>

  <section class="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
    <h2 class="text-base font-semibold text-slate-900 dark:text-white">How Temporary Email Works</h2>
    <p>
      When you open SadhuGmail, the server generates a cryptographically random email address and a
      separate high-entropy access token for your browser session. Only the secure hash of that
      token is stored on the server, ensuring that no one can read your inbox by guessing the
      public email address alone.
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
      <li>Temporary email address, creation timestamp, expiration timestamp, and hashed access token.</li>
      <li>Incoming email metadata (sender, recipient, subject, timestamp), parsed bodies, and attachments while the inbox is active.</li>
      <li>No user accounts, passwords, or personal profile data are collected.</li>
    </ul>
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

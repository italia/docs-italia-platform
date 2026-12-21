/**
 * Limite di frequenza in memoria, a finestra fissa: al più `max` richieste per
 * chiave (l'indirizzo del client) in ogni finestra di `windowMs`. Vale per
 * singola replica del server: con più repliche il limite effettivo si
 * moltiplica, il che basta a fermare un abuso senza un archivio comune.
 */
export function rateLimiter(max: number, windowMs: number, now: () => number = Date.now): (key: string) => boolean {
  const counts = new Map<string, { start: number; n: number }>();
  let sweep = now();
  return (key) => {
    const t = now();
    // ogni tanto si tolgono le finestre scadute, perché la mappa non cresca senza limite
    if (t - sweep > windowMs) {
      for (const [k, w] of counts) if (t - w.start >= windowMs) counts.delete(k);
      sweep = t;
    }
    const w = counts.get(key);
    if (!w || t - w.start >= windowMs) {
      counts.set(key, { start: t, n: 1 });
      return true;
    }
    w.n++;
    return w.n <= max;
  };
}

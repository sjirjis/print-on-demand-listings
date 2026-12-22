// Simulated Etsy. Nothing leaves this program. It keeps drafts per visitor so repeats update, not duplicate.
export function simulatedEtsy({ visitor, delay }) {
  const down = () => { throw new Error('Etsy did not answer (simulated outage)'); };
  let turn = 0;
  return {
    // With the "make Etsy fail" switch on, the 1st, 3rd... listing that needs Etsy fails.
    willFail() { return visitor.failMode && turn++ % 2 === 0; },
    async saveDraft(listing, hash, fail) {
      await delay();
      if (fail) down();
      const have = visitor.etsy[listing.key];
      const id = have?.id || String(1500000000 + visitor.nextEtsy++);
      visitor.etsy[listing.key] = { ...have, id, hash, title: listing.title };
      return { action: have ? 'updated' : 'created', id };
    },
    async attachPhotos(listing, photoHash) {
      const draft = visitor.etsy[listing.key];
      if (draft.photoHash === photoHash) return 0;
      await delay();
      draft.photoHash = photoHash;
      draft.photos = listing.colors.length;
      return draft.photos;
    },
  };
}

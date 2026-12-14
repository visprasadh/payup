// Online play: wormhole-style codes ("7-tiger-harbour") that name a private
// WebRTC room. Shared by the app (Node) and the game pages (browser).
(function (root) {
  'use strict';
  const WORDS = ('acorn amber anchor apple arcade atlas attic autumn badger bagel bamboo banjo barley basil beacon beetle ' +
    'bishop biscuit blossom bonfire bramble breeze bridge brook bubble buckle cabin cactus camel candle canyon carrot ' +
    'castle cedar cello cherry chess cider cinder citrus clover cobalt comet copper coral cosmos cotton coyote crayon ' +
    'cricket crystal cupcake dahlia daisy delta denim desert dingo dolphin domino dragon drum dune eagle echo ' +
    'ember emerald falcon fennel ferry fiddle fig firefly flint forest fossil fox galaxy garden garnet gecko ' +
    'ginger glacier goblet gopher granite grape gravy guitar gull hammock harbour hazel hedge heron hickory honey ' +
    'iceberg igloo indigo island ivory jackal jade jasmine jelly jigsaw juniper kayak kettle kiwi koala lagoon ' +
    'lantern lava lemon lily lime llama lobster locket lotus lunar lynx magnet mango maple marble meadow melon ' +
    'meteor mint mirror mocha monsoon moose mosaic muffin mustard nectar needle nickel nimbus nutmeg oasis olive ' +
    'onyx opal orbit orchid otter owl paddle panda papaya parrot peach pebble pepper pickle pigeon pilot pine ' +
    'pistachio planet plum pocket pony poppy prairie pretzel puffin pumpkin quartz quill rabbit radish raven reef ' +
    'ribbon river robin rocket ruby saffron salmon sapphire satin scarlet seal sequoia shadow sherbet silver sketch ' +
    'sparrow spruce squid stardust sunset swan tango teapot thistle thunder tiger toffee topaz tortoise tulip tundra ' +
    'turnip umber valley velvet violet volcano waffle walnut walrus willow wizard yak yarrow yeti zebra zephyr zinc').split(' ');

  function makeCode() {
    const pick = n => {
      const a = new Uint32Array(1);
      (root.crypto || require('crypto').webcrypto).getRandomValues(a);
      return a[0] % n;
    };
    return `${1 + pick(99)}-${WORDS[pick(WORDS.length)]}-${WORDS[pick(WORDS.length)]}`;
  }
  // "7 Tiger  harbour" → "7-tiger-harbour"
  const normalize = s => String(s || '').trim().toLowerCase().replace(/[\s_.]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const valid = s => /^\d{1,2}-[a-z]+-[a-z]+$/.test(normalize(s));

  // Join the room for a code. TURN relays come from config.js plus any `ice` given.
  function openRoom(code, ice) {
    const c = normalize(code);
    const cfg = { appId: 'payup.lan/v1', password: 'payup:' + c, identity: 'none' };
    const turn = [...((root.PAYUP_CONFIG && root.PAYUP_CONFIG.turn) || []), ...(ice || [])];
    if (turn.length) cfg.turnConfig = turn;
    // ?relay=only forbids direct connections: for testing the TURN relay, or forcing it.
    try { if (new URLSearchParams(root.location.search).get('relay') === 'only') cfg.rtcConfig = { iceTransportPolicy: 'relay' }; } catch (e) { }
    return root.PayUpRTC.joinRoom(cfg, 'table-' + c);
  }

  const api = { WORDS, makeCode, normalize, valid, openRoom };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PayUpOnline = api;
})(typeof window !== 'undefined' ? window : globalThis);

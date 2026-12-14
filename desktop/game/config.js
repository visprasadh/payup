// Relay (TURN) servers, used only when two players' networks can't connect
// directly (mobile data, carrier-grade NAT, strict office/university Wi-Fi).
// Example: [{ urls: ['turn:standard.relay.metered.ca:80', 'turns:standard.relay.metered.ca:443?transport=tcp'],
//            username: '…', credential: '…' }]
// These are public in the page: use a free-plan account so misuse can't cost money.
window.PAYUP_CONFIG = {
  turn: [],
};

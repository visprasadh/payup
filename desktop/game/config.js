// Relay (TURN) servers, used only when two players' networks can't connect
// directly (mobile data, carrier-grade NAT, strict office/university Wi-Fi).
// Example: [{ urls: ['turn:standard.relay.metered.ca:80', 'turns:standard.relay.metered.ca:443?transport=tcp'],
//            username: '…', credential: '…' }]
// These are public in the page: use a free-plan account so misuse can't cost money.
window.PAYUP_CONFIG = {
  // Metered free plan (Open Relay): the worst misuse can do is use up the monthly allowance.
  turn: [{
    urls: [
      'turn:standard.relay.metered.ca:80',
      'turn:standard.relay.metered.ca:80?transport=tcp',
      'turn:standard.relay.metered.ca:443',
      'turns:standard.relay.metered.ca:443?transport=tcp',
    ],
    username: 'e6439db6f79c97cefdefcad6',
    credential: 'cDaXrrLHQVzg/a2f',
  }],
};

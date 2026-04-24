const request = require('supertest');

async function seedHcmBalances(httpServer, entries) {
  return request(httpServer)
    .post('/mock-hcm/batch-balances')
    .send(entries)
    .expect(201);
}

async function getMockHcmBalance(httpServer, employeeId, locationId) {
  const response = await request(httpServer)
    .get('/mock-hcm/balances')
    .query({ employeeId, locationId })
    .expect(200);

  return response.body.data;
}

module.exports = {
  seedHcmBalances,
  getMockHcmBalance,
};

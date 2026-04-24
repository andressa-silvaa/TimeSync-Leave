async function resetTestState(prisma, hcmService) {
  await prisma.idempotencyKey.deleteMany();
  await prisma.syncLog.deleteMany();
  await prisma.timeOffRequest.deleteMany();
  await prisma.balanceSnapshot.deleteMany();

  if (hcmService) {
    hcmService.reset();
  }
}

module.exports = {
  resetTestState,
};

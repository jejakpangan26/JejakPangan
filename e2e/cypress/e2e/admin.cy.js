// Alur Admin Sistem. Butuh akun dari Backend/db/seed.mjs, jadi hanya dijalankan
// terhadap database CI atau database lokal yang di-seed.

describe('Admin Sistem', () => {
  it('PIN salah ditolak dengan pesan yang terlihat', () => {
    cy.masukAdmin('000000');
    cy.get('[role="alert"]').should('be.visible');
    cy.location('pathname').should('eq', '/login');
  });

  it('login dengan nomor HP + PIN, lalu memantau alat IoT', () => {
    cy.masukAdmin();
    cy.location('pathname', { timeout: 15_000 }).should('match', /^\/dashboard/);

    cy.contains('a', 'Monitoring IoT').click();
    cy.contains('h1', 'Monitoring Alat IoT').should('be.visible');
    // Database CI kosong: alat penggilingan (MILL_DEVICE_ID) tampil sebagai belum terhubung.
    cy.contains('ricegrader-001').should('be.visible');
    cy.contains('Belum pernah terhubung').should('be.visible');
    cy.contains('Tidak ada masalah yang perlu ditangani').should('be.visible');
  });
});

import { expect } from 'chai';
import { network } from 'hardhat';

const { ethers } = await network.create();

const HASH = '0x' + 'ab'.repeat(32);
const CID = 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy';
const OK = 1n;
const DEFECT = 2n;

async function deploy() {
  const [admin, minter, distributor, orang] = await ethers.getSigners();
  const c = await ethers.deployContract('JejakPanganBatch', [admin.address, minter.address]);
  return { c, admin, minter, distributor, orang, asMinter: c.connect(minter) };
}

describe('JejakPanganBatch', function () {
  describe('mintBatch (F-03)', function () {
    it('mencetak token ke minter dan mencatat hash + CID', async function () {
      const { c, minter, asMinter } = await deploy();

      await expect(asMinter.mintBatch(12n, 40n, HASH, CID))
        .to.emit(c, 'BatchMinted')
        .withArgs(12n, 40n, HASH, CID);

      expect(await c.balanceOf(minter.address, 12n)).to.equal(40n);
      const [dataHash, ipfsCID, timestamp, exists] = await c.verifyBatch(12n);
      expect(dataHash).to.equal(HASH);
      expect(ipfsCID).to.equal(CID);
      expect(timestamp).to.be.greaterThan(0n);
      expect(exists).to.equal(true);
      expect(await c.uri(12n)).to.equal(`ipfs://${CID}`);
    });

    it('batch yang sama tidak bisa di-mint dua kali', async function () {
      const { c, asMinter } = await deploy();
      await asMinter.mintBatch(1n, 10n, HASH, CID);
      await expect(asMinter.mintBatch(1n, 10n, HASH, CID)).to.be.revertedWithCustomError(c, 'BatchAlreadyMinted');
    });

    it('menolak unitCount nol, hash kosong, dan CID kosong', async function () {
      const { c, asMinter } = await deploy();
      await expect(asMinter.mintBatch(1n, 0n, HASH, CID)).to.be.revertedWithCustomError(c, 'ZeroUnitCount');
      await expect(asMinter.mintBatch(1n, 1n, ethers.ZeroHash, CID)).to.be.revertedWithCustomError(c, 'EmptyDataHash');
      await expect(asMinter.mintBatch(1n, 1n, HASH, '')).to.be.revertedWithCustomError(c, 'EmptyIpfsCid');
    });

    it('hanya MINTER_ROLE yang boleh mint — admin pun tidak', async function () {
      const { c, admin, orang } = await deploy();
      await expect(c.connect(orang).mintBatch(1n, 1n, HASH, CID)).to.be.revertedWithCustomError(
        c,
        'AccessControlUnauthorizedAccount'
      );
      await expect(c.connect(admin).mintBatch(1n, 1n, HASH, CID)).to.be.revertedWithCustomError(
        c,
        'AccessControlUnauthorizedAccount'
      );
    });

    it('batch yang belum ada: verifyBatch exists=false dan uri kosong', async function () {
      const { c } = await deploy();
      const [, , , exists] = await c.verifyBatch(99n);
      expect(exists).to.equal(false);
      expect(await c.uri(99n)).to.equal('');
    });
  });

  describe('serah terima (F-06 / F-10)', function () {
    it('addHandoff memindahkan token dan mencatat riwayat Pending', async function () {
      const { c, minter, distributor, asMinter } = await deploy();
      await asMinter.mintBatch(5n, 20n, HASH, CID);

      await expect(asMinter.addHandoff(5n, distributor.address, 20n))
        .to.emit(c, 'HandoffRecorded')
        .withArgs(5n, distributor.address, 20n, (t) => t > 0n);

      expect(await c.balanceOf(distributor.address, 5n)).to.equal(20n);
      expect(await c.balanceOf(minter.address, 5n)).to.equal(0n);
      expect(await c.handoffCount(5n)).to.equal(1n);
      const h = await c.getHandoff(5n, 0n);
      expect(h.to).to.equal(distributor.address);
      expect(h.condition).to.equal(0n);
    });

    it('addHandoff untuk batch yang belum di-mint ditolak', async function () {
      const { c, distributor, asMinter } = await deploy();
      await expect(asMinter.addHandoff(7n, distributor.address, 1n)).to.be.revertedWithCustomError(c, 'BatchNotFound');
    });

    it('recordReceipt: backend mencatat penerimaan atas nama distributor tanpa wallet', async function () {
      const { c, distributor, asMinter } = await deploy();
      const laporan = ethers.id('kondisi:Baik');
      await asMinter.mintBatch(5n, 20n, HASH, CID);
      await asMinter.addHandoff(5n, distributor.address, 20n);

      await expect(asMinter.recordReceipt(5n, distributor.address, OK, laporan))
        .to.emit(c, 'ReceiptConfirmed')
        .withArgs(5n, distributor.address, OK, laporan);

      const h = await c.getHandoff(5n, 0n);
      expect(h.condition).to.equal(OK);
      expect(h.reportHash).to.equal(laporan);
      expect(h.confirmedAt).to.be.greaterThan(0n);
    });

    it('penolakan (F-10) dicatat sebagai Defect dan tidak bisa dikonfirmasi ulang', async function () {
      const { c, distributor, asMinter } = await deploy();
      await asMinter.mintBatch(5n, 20n, HASH, CID);
      await asMinter.addHandoff(5n, distributor.address, 20n);
      await asMinter.recordReceipt(5n, distributor.address, DEFECT, ethers.id('alasan:apek'));

      expect((await c.getHandoff(5n, 0n)).condition).to.equal(DEFECT);
      await expect(asMinter.recordReceipt(5n, distributor.address, OK, ethers.ZeroHash)).to.be.revertedWithCustomError(
        c,
        'NoPendingHandoff'
      );
    });

    it('confirmReceipt oleh distributor yang memegang wallet sendiri', async function () {
      const { c, distributor, asMinter } = await deploy();
      await asMinter.mintBatch(5n, 20n, HASH, CID);
      await asMinter.addHandoff(5n, distributor.address, 20n);

      await expect(c.connect(distributor).confirmReceipt(5n, OK, ethers.ZeroHash))
        .to.emit(c, 'ReceiptConfirmed')
        .withArgs(5n, distributor.address, OK, ethers.ZeroHash);
    });

    it('confirmReceipt ditolak untuk yang tidak memegang token', async function () {
      const { c, orang, asMinter, distributor } = await deploy();
      await asMinter.mintBatch(5n, 20n, HASH, CID);
      await asMinter.addHandoff(5n, distributor.address, 20n);
      await expect(c.connect(orang).confirmReceipt(5n, OK, ethers.ZeroHash)).to.be.revertedWithCustomError(
        c,
        'NotBatchHolder'
      );
    });

    it('kondisi Pending tidak sah sebagai hasil konfirmasi', async function () {
      const { c, distributor, asMinter } = await deploy();
      await asMinter.mintBatch(5n, 20n, HASH, CID);
      await asMinter.addHandoff(5n, distributor.address, 20n);
      await expect(asMinter.recordReceipt(5n, distributor.address, 0n, ethers.ZeroHash)).to.be.revertedWithCustomError(
        c,
        'InvalidCondition'
      );
    });

    it('recordReceipt hanya untuk MINTER_ROLE', async function () {
      const { c, distributor, asMinter } = await deploy();
      await asMinter.mintBatch(5n, 20n, HASH, CID);
      await asMinter.addHandoff(5n, distributor.address, 20n);
      await expect(
        c.connect(distributor).recordReceipt(5n, distributor.address, OK, ethers.ZeroHash)
      ).to.be.revertedWithCustomError(c, 'AccessControlUnauthorizedAccount');
    });
  });

  // Contract tidak punya fungsi burn. Backend (services/burn.js) mem-burn batch
  // uji dengan mengirim seluruh unit dari wallet recorder ke 0x...dEaD lewat
  // safeTransferFrom ERC-1155 standar. Test ini memastikan cara itu jalan di
  // contract yang sudah ter-deploy, tanpa perlu deploy ulang.
  describe('burn lewat alamat mati (batch uji)', function () {
    const DEAD = '0x000000000000000000000000000000000000dEaD';

    it('minter mengirim seluruh unit ke 0x...dEaD; catatan mint tetap bisa dibaca', async function () {
      const { c, minter, asMinter } = await deploy();
      await asMinter.mintBatch(69n, 50n, HASH, CID);

      await expect(asMinter.safeTransferFrom(minter.address, DEAD, 69n, 50n, '0x'))
        .to.emit(c, 'TransferSingle')
        .withArgs(minter.address, minter.address, DEAD, 69n, 50n);

      expect(await c.balanceOf(minter.address, 69n)).to.equal(0n);
      expect(await c.balanceOf(DEAD, 69n)).to.equal(50n);
      const [dataHash, , , exists] = await c.verifyBatch(69n);
      expect(exists).to.equal(true);
      expect(dataHash).to.equal(HASH);
    });

    it('token yang sudah diserahkan ke distributor tidak bisa di-burn minter', async function () {
      const { c, minter, distributor, asMinter } = await deploy();
      await asMinter.mintBatch(70n, 10n, HASH, CID);
      await asMinter.addHandoff(70n, distributor.address, 10n);
      await expect(asMinter.safeTransferFrom(minter.address, DEAD, 70n, 10n, '0x')).to.be.revertedWithCustomError(
        c,
        'ERC1155InsufficientBalance'
      );
    });

    it('alamat nol ditolak, karena itu dipakai 0x...dEaD', async function () {
      const { c, minter, asMinter } = await deploy();
      await asMinter.mintBatch(71n, 5n, HASH, CID);
      await expect(asMinter.safeTransferFrom(minter.address, ethers.ZeroAddress, 71n, 5n, '0x')).to.be.revertedWithCustomError(
        c,
        'ERC1155InvalidReceiver'
      );
    });
  });

  it('konstruktor menolak alamat nol', async function () {
    const { c, admin } = await deploy();
    const factory = await ethers.getContractFactory('JejakPanganBatch');
    // Matcher butuh instance contract sebagai sumber interface error, bukan
    // factory. Kalau diberi factory, matcher gagal sebelum promise deploy
    // di-await, dan rejection-nya menjatuhkan seluruh proses mocha.
    await expect(factory.deploy(admin.address, ethers.ZeroAddress)).to.be.revertedWithCustomError(c, 'ZeroAddress');
  });

  it('mendukung interface ERC-1155 dan AccessControl', async function () {
    const { c } = await deploy();
    expect(await c.supportsInterface('0xd9b67a26')).to.equal(true); // ERC-1155
    expect(await c.supportsInterface('0x7965db0b')).to.equal(true); // IAccessControl
  });
});

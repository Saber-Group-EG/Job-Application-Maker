// Downloads an e-signed contract as a PDF with its signature seal (the same
// document the contract page produces).
import { jobContractsService as contractsService } from '../services/contractsService';
import { downloadContractAsPdf } from './contractPdfGenerator';

export async function downloadSignedContract(contractId: string, lang: 'en' | 'ar') {
  const sig = await contractsService.getSignature(contractId);
  if (!sig?.snapshot || !sig.signedAt) throw new Error('This contract has no electronic signature');
  await downloadContractAsPdf(sig.snapshot, lang, undefined, {
    signerName: sig.signerName,
    signedAt: sig.signedAt,
    signatureType: sig.signatureType,
    signatureImage: sig.signatureImage,
    email: sig.sentTo?.email,
    ip: sig.ip,
    userAgent: sig.userAgent,
    fingerprint: sig.snapshotHash,
    seal: sig.sealHash,
  });
}

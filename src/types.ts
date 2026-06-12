export interface User {
  userId: string;
  displayName: string;
  username?: string;
  email: string;
  phoneNumber: string;
  role: "pending" | "admin" | "qs" | "accountant" | "director";
  isActive: boolean;
  createdAt?: string;
}

export interface Project {
  projectId: string;
  projectName: string;
  location?: string;
  status?: string;
  createdAt?: string;
}

export interface Contract {
  contractId: string;
  contractNo: string;
  contractName: string;
  projectId: string;
  projectName: string;
  signDate: string;
  category: string;
  baseValue: number;
  addendaValue: number;
  advanceTotal: number;
  paidTotal: number;
  settledValue: number;
  clientName: string;
  contractorA: string;
  contractorB: string;
  status: "đang thực hiện" | "hoàn thành";
  warrantyDuration?: string;
  warrantyGuarantee?: number;
  driveFolderId?: string;
  addenda?: ContractAddendum[];
}

export interface ContractAddendum {
  addendumId: string;
  title: string;
  signDate: string;
  value: number;
}

export interface PaymentStage {
  stageId: string;
  contractId: string;
  type: "advance" | "milestone" | "settlement" | "boq";
  stageName: string;
  percentage: number;
  expectedAmount: number;
  actualAmount: number;
  status: string;
  invoiceNo: string;
  invoiceDate?: string;
  invoiceValue?: number;
  receivedDate: string;
  completedDate?: string;
  cumulativeAmount?: number;
  settlementFinalValue?: number;
  settlementProposedPayment?: number;
  settlementWarrantyValue?: number;
  settlementWarrantyExpiryDate?: string;
  advanceMethod?: "bank_guarantee" | "direct_transfer";
  advanceBankName?: string;
  advanceGuaranteeNo?: string;
  advanceGuaranteeIssuedDate?: string;
  advanceGuaranteeExpiryDate?: string;
  advanceGuaranteeValue?: number;
  advanceOwnerPaidBankDate?: string;
  advanceBankReleasedDate?: string;
  advanceDirectReceivedDate?: string;
  cashReceipts?: CashReceipt[];
  fileDriveId?: string;
  fileName?: string;
  fileViewUrl?: string;
}

export interface CashReceipt {
  receiptId: string;
  receivedDate: string;
  amount: number;
  source?: string;
  note?: string;
}

export interface ContractNote {
  contractId: string;
  content: string;
  updatedAt: string;
  updatedBy: string;
  updatedByName?: string;
}

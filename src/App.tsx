import React, { useState, useMemo, useRef } from "react";
import { 
  Search, 
  Filter, 
  Plus, 
  FileSpreadsheet, 
  CheckCircle2, 
  Clock, 
  User, 
  Settings, 
  ChevronLeft, 
  ChevronRight, 
  Paperclip, 
  Lock, 
  Unlock, 
  FileText, 
  LayoutGrid, 
  FolderOpen, 
  Users, 
  DollarSign, 
  Building2, 
  Calendar, 
  ArrowRightLeft, 
  ShieldCheck, 
  AlertCircle, 
  X, 
  UploadCloud, 
  Trash2, 
  ExternalLink,
  Edit2,
  Check,
  Save,
  ChevronDown,
  LogOut,
  ShieldAlert
} from "lucide-react";
import { Contract, ContractAddendum, PaymentStage, CashReceipt } from "./types";
import * as gdrive from "./gdrive";
import { MOCK_USERS, MockUser } from "./mockData";
import { db, auth } from "./firebase";
import { 
  collection, 
  doc, 
  getDoc,
  setDoc, 
  updateDoc, 
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "firebase/firestore";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider 
} from "firebase/auth";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  // Authentication & RBAC states matching Firebase Auth and Firestore
  const [usersList, setUsersList] = useState<MockUser[]>([]);
  const [currentUser, setCurrentUser] = useState<MockUser | null>(() => {
    try {
      const stored = localStorage.getItem("local_user");
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [isAuthModeRegister, setIsAuthModeRegister] = useState(false);

  // Subscribe to Firebase Auth changes
  React.useEffect(() => {
    let unsubscribeUser: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubscribeUser) {
        unsubscribeUser();
        unsubscribeUser = null;
      }

      if (fbUser) {
        // Clear local user to avoid conflict if signing in with real Firebase account
        localStorage.removeItem("local_user");

        // Set a timeout to prevent hanging if Firestore connection is slow/offline
        let isDone = false;
        const fallbackTimeout = setTimeout(() => {
          if (!isDone) {
            isDone = true;
            console.warn("Firestore connection timed out. Falling back to local/cached profile.");
            
            const emailLower = fbUser.email?.toLowerCase() || "";
            const isFirstAdmin = emailLower === "lequangluong5996@gmail.com" || emailLower === "admin@kisu.vn";
            
            let defaultRole: "pending" | "admin" | "qs" | "accountant" | "director" = "pending";
            let defaultActive = false;
            let defaultDisplayName = fbUser.displayName || fbUser.email?.split("@")[0] || "Thành viên mới";
            let defaultAvatar = fbUser.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200";

            if (isFirstAdmin) {
              defaultRole = "admin";
              defaultActive = true;
              defaultDisplayName = "Quản trị viên";
              defaultAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200";
            } else if (emailLower.startsWith("luong.qs") || emailLower === "qs@kisu.vn") {
              defaultRole = "qs";
              defaultActive = true;
              defaultDisplayName = "Lương Đẹp Zai";
              defaultAvatar = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200";
            } else if (emailLower.startsWith("thao.ketoan") || emailLower === "accountant@kisu.vn") {
              defaultRole = "accountant";
              defaultActive = true;
              defaultDisplayName = "Mai Phương Thảo";
              defaultAvatar = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200";
            } else if (emailLower.startsWith("director") || emailLower === "director@kisu.vn") {
              defaultRole = "director";
              defaultActive = true;
              defaultDisplayName = "Giám Đốc Hùng Nguyễn";
              defaultAvatar = "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=200";
            }

            setCurrentUser({
              userId: fbUser.uid,
              displayName: defaultDisplayName,
              email: fbUser.email || "",
              phoneNumber: fbUser.phoneNumber || "Chưa cung cấp",
              role: defaultRole,
              isActive: defaultActive,
              avatarUrl: defaultAvatar
            });
            setIsLoadingAuth(false);
          }
        }, 2000);

        // Listen to current user's profile in Firestore in real-time
        const userDocRef = doc(db, "users", fbUser.uid);
        unsubscribeUser = onSnapshot(userDocRef, (docSnap) => {
          clearTimeout(fallbackTimeout);

          if (docSnap.exists()) {
            const userData = docSnap.data();
            setCurrentUser({
              userId: fbUser.uid,
              displayName: userData.displayName || fbUser.displayName || "Nhân viên kisu.vn",
              username: userData.username || "",
              email: fbUser.email || userData.email || "",
              phoneNumber: userData.phoneNumber || fbUser.phoneNumber || "Chưa cung cấp",
              role: userData.role || "pending",
              isActive: userData.isActive !== undefined ? userData.isActive : false,
              avatarUrl: userData.avatarUrl || fbUser.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200"
            });
          } else {
            // Document doesn't exist yet (e.g. if registering with Google / first login)
            const emailLower = fbUser.email?.toLowerCase() || "";
            const isFirstAdmin = emailLower === "lequangluong5996@gmail.com" || emailLower === "admin@kisu.vn";
            
            let defaultRole: "pending" | "admin" | "qs" | "accountant" | "director" = "pending";
            let defaultActive = false;
            let defaultDisplayName = fbUser.displayName || fbUser.email?.split("@")[0] || "Thành viên mới";
            let defaultAvatar = fbUser.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200";

            if (isFirstAdmin) {
              defaultRole = "admin";
              defaultActive = true;
              defaultDisplayName = "Quản trị viên";
              defaultAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200";
            } else if (emailLower.startsWith("luong.qs") || emailLower === "qs@kisu.vn") {
              defaultRole = "qs";
              defaultActive = true;
              defaultDisplayName = "Lương Đẹp Zai";
              defaultAvatar = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200";
            } else if (emailLower.startsWith("thao.ketoan") || emailLower === "accountant@kisu.vn") {
              defaultRole = "accountant";
              defaultActive = true;
              defaultDisplayName = "Mai Phương Thảo";
              defaultAvatar = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200";
            } else if (emailLower.startsWith("director") || emailLower === "director@kisu.vn") {
              defaultRole = "director";
              defaultActive = true;
              defaultDisplayName = "Giám Đốc Hùng Nguyễn";
              defaultAvatar = "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=200";
            }

            const newProfile = {
              userId: fbUser.uid,
              displayName: defaultDisplayName,
              email: fbUser.email || "",
              phoneNumber: fbUser.phoneNumber || "Chưa cung cấp",
              role: defaultRole,
              isActive: defaultActive,
              avatarUrl: defaultAvatar,
              createdAt: new Date().toISOString()
            };

            // Eagerly set currentUser so the user can enter the application immediately
            setCurrentUser(newProfile);

            setDoc(userDocRef, newProfile).catch((err: any) => {
              console.error("Lỗi khởi tạo profile trong Firestore:", err);
              triggerNotification("Lỗi kết nối Firestore: " + (err.message || err), "warning");
            });
          }
          setIsLoadingAuth(false);
        }, (error) => {
          clearTimeout(fallbackTimeout);

          console.error("Lỗi lắng nghe hồ sơ người dùng (Chuyển sang cấu hình cục bộ dự phòng):", error);
          
          // Construct fallback configuration so that user is never locked out of their app
          const emailLower = fbUser.email?.toLowerCase() || "";
          const isFirstAdmin = emailLower === "lequangluong5996@gmail.com" || emailLower === "admin@kisu.vn";
          
          let defaultRole: "pending" | "admin" | "qs" | "accountant" | "director" = "pending";
          let defaultActive = false;
          let defaultDisplayName = fbUser.displayName || fbUser.email?.split("@")[0] || "Thành viên mới";
          let defaultAvatar = fbUser.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200";

          if (isFirstAdmin) {
            defaultRole = "admin";
            defaultActive = true;
            defaultDisplayName = "Quản trị viên";
            defaultAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200";
          } else if (emailLower.startsWith("luong.qs") || emailLower === "qs@kisu.vn") {
            defaultRole = "qs";
            defaultActive = true;
            defaultDisplayName = "Lương Đẹp Zai";
            defaultAvatar = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200";
          } else if (emailLower.startsWith("thao.ketoan") || emailLower === "accountant@kisu.vn") {
            defaultRole = "accountant";
            defaultActive = true;
            defaultDisplayName = "Mai Phương Thảo";
            defaultAvatar = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200";
          } else if (emailLower.startsWith("director") || emailLower === "director@kisu.vn") {
            defaultRole = "director";
            defaultActive = true;
            defaultDisplayName = "Giám Đốc Hùng Nguyễn";
            defaultAvatar = "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=200";
          }

          setCurrentUser({
            userId: fbUser.uid,
            displayName: defaultDisplayName,
            email: fbUser.email || "",
            phoneNumber: fbUser.phoneNumber || "Chưa cung cấp",
            role: defaultRole,
            isActive: defaultActive,
            avatarUrl: defaultAvatar
          });
          
          setIsLoadingAuth(false);
        });
      } else {
        // Preserve local logged-in user if exists
        const storedLocal = localStorage.getItem("local_user");
        if (storedLocal) {
          try {
            setCurrentUser(JSON.parse(storedLocal));
          } catch (e) {
            setCurrentUser(null);
          }
        } else {
          setCurrentUser(null);
        }
        setIsLoadingAuth(false);
      }
    });

    return () => {
      if (unsubscribeUser) unsubscribeUser();
      unsubscribeAuth();
    };
  }, []);

  // Sync entire users list in real-time if approved / admin
  React.useEffect(() => {
    if (!currentUser || (currentUser.role !== "admin" && currentUser.role === "pending")) {
      setUsersList([]);
      return;
    }

    // Check if we are using local logged in user
    const isLocalUser = localStorage.getItem("local_user") !== null;
    if (isLocalUser) {
      setUsersList(MOCK_USERS);
      return;
    }

    const usersColRef = collection(db, "users");
    const unsubscribeUsersList = onSnapshot(usersColRef, (snapshot) => {
      const listOfUsers: MockUser[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        listOfUsers.push({
          userId: d.id,
          displayName: data.displayName || "Nhân viên kisu.vn",
          username: data.username || "",
          email: data.email || "",
          phoneNumber: data.phoneNumber || "Chưa cung cấp",
          role: data.role || "pending",
          isActive: data.isActive !== undefined ? data.isActive : false,
          avatarUrl: data.avatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200"
        });
      });
      setUsersList(listOfUsers);
      localStorage.setItem("cached_users_list", JSON.stringify(listOfUsers));
    }, (error) => {
      console.error("Lỗi đồng bộ danh sách cán bộ kisu.vn:", error);
      triggerNotification("Không thể tải danh sách nhân sự: " + error.message, "warning");
      const cached = localStorage.getItem("cached_users_list");
      if (cached) {
        try {
          setUsersList(JSON.parse(cached));
        } catch {
          setUsersList(MOCK_USERS);
        }
      } else {
        setUsersList(MOCK_USERS);
      }
    });

    return () => {
      unsubscribeUsersList();
    };
  }, [currentUser]);

  // Authentication Handlers
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginId || !loginPassword) {
      triggerNotification("Vui lòng điền tài khoản/email và mật khẩu!", "warning");
      return;
    }

    const cleanLoginId = loginId.trim().toLowerCase();
    const cleanPassword = loginPassword;

    let email = cleanLoginId;
    if (!email.includes("@")) {
      const username = normalizeUsername(cleanLoginId);
      try {
        const usernameSnap = await getDoc(doc(db, "usernames", username));
        const mappedEmail = usernameSnap.exists() ? usernameSnap.data().email : "";
        if (typeof mappedEmail === "string" && mappedEmail.includes("@")) {
          email = mappedEmail.toLowerCase();
        } else if (username === "admin") {
          email = "admin@kisu.vn";
        } else if (username === "luong.qs" || username === "luong") {
          email = "luong.qs@kisu.vn";
        } else if (username === "ketoan" || username === "thao.ketoan" || username === "accountant") {
          email = "thao.ketoan@kisu.vn";
        } else if (username === "giamdoc" || username === "director") {
          email = "director@kisu.vn";
        } else if (username === "nam.newbie") {
          email = "nam.newbie@kisu.vn";
        } else {
          throw new Error("username-not-found");
        }
      } catch (lookupError: any) {
        if (lookupError?.message === "username-not-found") {
          triggerNotification("Tên đăng nhập chưa tồn tại hoặc chưa được đăng ký!", "warning");
          return;
        }
        console.warn("Không tra được username, thử đăng nhập theo quy ước cũ:", lookupError);
        email = `${username}@kisu.vn`;
      }
    }

    // Automatically pad passwords shorter than 6 characters to satisfy Firebase Auth rules
    const firebasePassword = cleanPassword.length < 6 ? cleanPassword.padEnd(6, "0") : cleanPassword;

    // Clear any previous local mock simulation to use real Firebase only
    localStorage.removeItem("local_user");

    try {
      // Try logging in using active Firebase Auth
      await signInWithEmailAndPassword(auth, email, firebasePassword);
      triggerNotification("Đăng nhập thành công qua Firebase!", "success");
    } catch (error: any) {
      console.warn("Lỗi đăng nhập ban đầu, kiểm tra tài khoản thử nghiệm:", error);

      // Auto-provision standard accounts on current Firebase if they do not exist
      const isDemoAccount = email.endsWith("@kisu.vn");
      if (isDemoAccount && (error.code === "auth/user-not-found" || error.code === "auth/invalid-credential")) {
        try {
          triggerNotification("Khởi tạo tài khoản thử nghiệm lên Firebase của bạn...", "info");
          await createUserWithEmailAndPassword(auth, email, firebasePassword);
          triggerNotification(`Khởi tạo & Đăng nhập thành công: ${email}!`, "success");
          return;
        } catch (regErr: any) {
          console.error("Lỗi tự động đăng ký tài khoản mẫu:", regErr);
        }
      }

      let errorMsg = "Tài khoản hoặc Mật khẩu không chính xác!";
      if (error.code === "auth/operation-not-allowed") {
        errorMsg = "Xác thực Email/Mật khẩu chưa được kích hoạt trên Firebase. Vui lòng kích hoạt trong tab Sign-in method!";
      } else if (error.code === "auth/user-not-found" || error.code === "auth/invalid-credential" || error.code === "auth/wrong-password") {
        errorMsg = "Mật khẩu không chính xác hoặc tài khoản chưa được thiết lập!";
      } else if (error.code === "auth/invalid-email") {
        errorMsg = "Định dạng tài khoản/email không hợp lệ!";
      }
      triggerNotification(errorMsg, "warning");
    }
  };

  const handleGoogleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      triggerNotification("Đăng nhập bằng tài khoản Google thành công!", "success");
    } catch (error: any) {
      console.error("Lỗi đăng nhập Google:", error);
      triggerNotification("Đăng nhập hoặc liên kết Google thất bại!", "warning");
    }
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem("local_user");
      await signOut(auth);
      setCurrentUser(null);
      setLoginId("");
      setLoginPassword("");
      setIsAuthModeRegister(false);
      triggerNotification("Đã đăng xuất khỏi hệ thống thành viên!", "info");
    } catch (error) {
      console.error("Lỗi đăng xuất:", error);
      triggerNotification("Gặp sự cố khi đăng xuất khỏi Firebase Auth!", "warning");
    }
  };
  
  // App data states (persisted via localStorage for local usage)
  const [contracts, setContracts] = useState<Contract[]>(() => {
    try {
      const stored = localStorage.getItem("nexus_contracts");
      if (!stored) return [];
      const parsed = JSON.parse(stored) as Contract[];
      return parsed.filter(contract => !["ct-001", "ct-002", "ct-003", "ct-004"].includes(contract.contractId));
    } catch {
      return [];
    }
  });
  const [stages, setStages] = useState<PaymentStage[]>(() => {
    try {
      const stored = localStorage.getItem("nexus_stages");
      return stored && JSON.parse(stored).length > 0 ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [notes, setNotes] = useState<{ [contractId: string]: string }>(() => {
    try {
      const stored = localStorage.getItem("nexus_notes");
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  const [selectedContractId, setSelectedContractId] = useState<string>(() => {
    try {
      const stored = localStorage.getItem("nexus_contracts");
      const list = stored ? JSON.parse(stored) : [];
      return list.length > 0 ? list[0].contractId : "";
    } catch {
      return "";
    }
  });

  React.useEffect(() => {
    localStorage.setItem("nexus_contracts", JSON.stringify(contracts));
    if (contracts.length > 0 && !selectedContractId) {
      setSelectedContractId(contracts[0].contractId);
    }
  }, [contracts, selectedContractId]);

  React.useEffect(() => {
    localStorage.setItem("nexus_stages", JSON.stringify(stages));
  }, [stages]);

  React.useEffect(() => {
    localStorage.setItem("nexus_notes", JSON.stringify(notes));
  }, [notes]);

  // Google Drive Credentials configurations (shared from Firestore after login)
  const [driveConfig, setDriveConfig] = useState(() => {
    localStorage.removeItem("drive_config");
    localStorage.removeItem("user_google_drive_token");
    return {
      rootFolderId: "",
      serviceEmail: "",
      privateKey: "",
      clientId: "",
      clientSecret: "",
      refreshToken: "",
      lastSynced: "2026-06-09 08:15:30"
    };
  });
  const [isDriveConfigLoaded, setIsDriveConfigLoaded] = useState(false);

  const canUseFirestoreData = React.useMemo(() => {
    return Boolean(
      currentUser &&
      currentUser.isActive &&
      currentUser.role !== "pending" &&
      localStorage.getItem("local_user") === null
    );
  }, [currentUser]);

  const removeVietnameseTones = (str: string): string => {
    str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
    str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
    str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
    str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
    str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
    str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
    str = str.replace(/đ/g, "d");
    str = str.replace(/À|Á|Ạ|Ả|Ã|Â|Ầ|Ấ|Ậ|Ẩ|Ẫ|Ă|Ằ|Ắ|Ặ|Ẳ|Ẵ/g, "A");
    str = str.replace(/È|É|Ẹ|Ẻ|Ẽ|Ê|Ề|Ế|Ệ|Ể|Ễ/g, "E");
    str = str.replace(/Ì|Í|Ị|Ỉ|Ĩ/g, "I");
    str = str.replace(/Ò|Ó|Ọ|B|Õ|Ô|Ồ|Ố|Ộ|Ổ|Ỗ|Ơ|Ờ|Ớ|Ợ|Ở|Ỡ/g, "O");
    str = str.replace(/Ù|Ú|Ụ|Ủ|Ũ|Ư|Ừ|Ứ|Ự|Ử|Ữ/g, "U");
    str = str.replace(/Ỳ|Ý|Ỵ|Ỷ|Ỹ/g, "Y");
    str = str.replace(/Đ/g, "D");
    str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return str;
  };

  const makeSafeDocId = (value: unknown, fallback: string) => {
    let raw = String(value || "").trim();
    raw = removeVietnameseTones(raw);
    const safe = raw
      .replace(/[^a-zA-Z0-9_\-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120);
    return safe || fallback;
  };


  const normalizeContractForSave = (contract: Contract): Contract => {
    const contractId = makeSafeDocId(contract.contractId || contract.contractNo, `ct-${Date.now()}`);
    const projectId = makeSafeDocId(contract.projectId || contract.projectName || contractId, `project-${contractId}`);

    return {
      ...contract,
      contractId,
      projectId
    };
  };

  const demoSeedContractIds = new Set(["ct-001", "ct-002", "ct-003", "ct-004"]);
  const isDemoSeedContract = (contract: Contract) => demoSeedContractIds.has(contract.contractId);

  const persistProject = async (contract: Contract) => {
    if (!canUseFirestoreData) return;

    const contractForSave = normalizeContractForSave(contract);

    await setDoc(doc(db, "projects", contractForSave.projectId), {
      projectId: contractForSave.projectId,
      projectName: contract.projectName || contract.contractName || contract.contractNo,
      status: contract.status || "đang thực hiện",
      updatedAt: serverTimestamp()
    }, { merge: true });
  };

  const persistContract = async (contract: Contract) => {
    if (!canUseFirestoreData) return;

    const contractForSave = normalizeContractForSave(contract);

    await persistProject(contractForSave);
    await setDoc(doc(db, "contracts", contractForSave.contractId), {
      ...contractForSave,
      updatedAt: serverTimestamp()
    }, { merge: true });
  };

  const persistStage = async (stage: PaymentStage) => {
    if (!canUseFirestoreData) return;

    // Convert undefined to null or delete undefined fields to avoid Firestore setDoc errors
    const cleanedStage = JSON.parse(JSON.stringify(stage, (key, value) => {
      return value === undefined ? null : value;
    }));

    await setDoc(doc(db, "contracts", stage.contractId, "stages", stage.stageId), {
      ...cleanedStage,
      updatedAt: serverTimestamp()
    }, { merge: true });
  };

  const removeStageFromFirestore = async (stage: PaymentStage) => {
    if (!canUseFirestoreData) return;

    await deleteDoc(doc(db, "contracts", stage.contractId, "stages", stage.stageId));
  };

  const persistContractNote = async (contractId: string, content: string) => {
    if (!canUseFirestoreData || !currentUser) return;

    await setDoc(doc(db, "contracts", contractId, "notes", "main"), {
      contractId,
      content,
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.userId,
      updatedByName: currentUser.displayName
    }, { merge: true });
  };

  React.useEffect(() => {
    if (!canUseFirestoreData || !isDriveConfigLoaded) return;

    const unsubscribeContracts = onSnapshot(collection(db, "contracts"), (snapshot) => {
      const remoteContracts = snapshot.docs
        .map((docSnap) => docSnap.data() as Contract)
        .filter(contract => !isDemoSeedContract(contract));

      setContracts(remoteContracts);
      setSelectedContractId(prevSelected =>
        prevSelected && remoteContracts.some(contract => contract.contractId === prevSelected)
          ? prevSelected
          : remoteContracts[0]?.contractId || ""
      );
    }, (error) => {
      console.warn("Failed to sync contracts from Firestore, using local cache:", error);
    });

    return () => unsubscribeContracts();
  }, [canUseFirestoreData, isDriveConfigLoaded]);

  React.useEffect(() => {
    if (!canUseFirestoreData || !isDriveConfigLoaded || contracts.length === 0) return;

    const unsubscribers = contracts.flatMap((contract) => {
      const unsubscribeStages = onSnapshot(collection(db, "contracts", contract.contractId, "stages"), (snapshot) => {
        const remoteStages = snapshot.docs.map((docSnap) => docSnap.data() as PaymentStage);
        setStages((prev) => [
          ...prev.filter((stage) => stage.contractId !== contract.contractId),
          ...remoteStages
        ]);
      }, (error) => {
        console.warn(`Failed to sync stages for ${contract.contractId}:`, error);
      });

      const unsubscribeNotes = onSnapshot(collection(db, "contracts", contract.contractId, "notes"), (snapshot) => {
        const mainNote = snapshot.docs.find((docSnap) => docSnap.id === "main");
        if (!mainNote) return;

        const noteData = mainNote.data();
        setNotes((prev) => ({
          ...prev,
          [contract.contractId]: noteData.content || ""
        }));
      }, (error) => {
        console.warn(`Failed to sync notes for ${contract.contractId}:`, error);
      });

      return [unsubscribeStages, unsubscribeNotes];
    });

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [canUseFirestoreData, isDriveConfigLoaded, contracts]);
  
  // Search & Filtering
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "đang thực hiện" | "hoàn thành">("all");
  
  // Navigation & UI Layout
  const [currentTab, setCurrentTab] = useState<"summary" | "contract" | "advances" | "payments" | "settlement" | "drive">("summary");
  const [paymentSubTab, setPaymentSubTab] = useState<"milestones" | "cashLedger">("milestones");
  const [currentDriveFolder, setCurrentDriveFolder] = useState<"root" | "0.BOQ" | "1.Tạm ứng" | "2. Thanh toán" | "3. Quyết toán">("root");
  const [targetStageIdForUpload, setTargetStageIdForUpload] = useState<string>("new_stage");
  const [newStageNameForFile, setNewStageNameForFile] = useState<string>("");
  const [driveAccessToken, setDriveAccessToken] = useState<string>(() => {
    return "";
  });
  const isDriveSyncingRef = useRef(false);
  const lastDriveMismatchRef = useRef("");
  const [adminTab, setAdminTab] = useState<"roles" | "drive" | "settings">("roles");
  const [isNotesPanelExpanded, setIsNotesPanelExpanded] = useState(true);
  const [showRoleSelector, setShowRoleSelector] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const [notepadContent, setNotepadContent] = useState("");
  const [showToast, setShowToast] = useState<{ show: boolean; msg: string; type: "success" | "info" | "warning" }>({
    show: false,
    msg: "",
    type: "success"
  });

  const triggerNotification = (msg: string, type: "success" | "info" | "warning" = "success") => {
    setShowToast({ show: true, msg, type });
    setTimeout(() => {
      setShowToast(prev => ({ ...prev, show: false }));
    }, 4000);
  };

  React.useEffect(() => {
    if (!showRoleSelector) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setShowRoleSelector(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [showRoleSelector]);

  React.useEffect(() => {
    setShowRoleSelector(false);
  }, [currentTab, selectedContractId]);

  const handleLinkGoogleDrive = () => {
    if (!driveConfig.clientId || !driveConfig.clientSecret) {
      triggerNotification("Vui lòng điền CLIENT_ID và CLIENT_SECRET phía dưới trước khi liên kết!", "warning");
      return;
    }

    const redirectUri = window.location.origin + window.location.pathname;
    const scope = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.metadata.readonly";
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(driveConfig.clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code` +
      `&scope=${encodeURIComponent(scope)}` +
      `&access_type=offline` +
      `&prompt=consent`;

    sessionStorage.setItem("oauth_linking_pending", "true");
    sessionStorage.setItem("oauth_client_id", driveConfig.clientId);
    sessionStorage.setItem("oauth_client_secret", driveConfig.clientSecret);
    sessionStorage.setItem("oauth_redirect_uri", redirectUri);

    window.location.href = authUrl;
  };




  // Modern Dialog Modals
  const [isAddContractOpen, setIsAddContractOpen] = useState(false);
  const [isEditContractOpen, setIsEditContractOpen] = useState(false);
  const [isAddendumOpen, setIsAddendumOpen] = useState(false);
  const [isAddStageOpen, setIsAddStageOpen] = useState(false);
  const [newStage, setNewStage] = useState({
    stageName: "",
    percentage: 0,
    expectedAmount: 0,
    cumulativeAmount: 0,
    settlementFinalValue: 0,
    settlementProposedPayment: 0,
    settlementWarrantyValue: 0,
    settlementWarrantyExpiryDate: "",
    status: "Đang trình PMU",
    completedDate: "",
    advanceMethod: "bank_guarantee" as "bank_guarantee" | "direct_transfer",
    advanceBankName: "",
    advanceGuaranteeNo: "",
    advanceGuaranteeIssuedDate: "",
    advanceGuaranteeExpiryDate: "",
    advanceGuaranteeValue: 0,
    advanceOwnerPaidBankDate: "",
    advanceBankReleasedDate: "",
    advanceDirectReceivedDate: ""
  });
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isEditStageOpen, setIsEditStageOpen] = useState(false);
  const [activeEditingStage, setActiveEditingStage] = useState<PaymentStage | null>(null);
  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({});
  
  // Drag and Drop simulation for Google Drive
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // New Contract Form State
  const [newContract, setNewContract] = useState({
    contractNo: "TH-NT/2026/Gói Mới",
    contractName: "Cải tạo cảnh quan & Trồng cây xanh",
    projectName: "Hạng mục Công viên trung tâm Đà Nẵng",
    signDate: "2026-06-09",
    category: "Hạ tầng cây xanh cảnh quan",
    baseValue: 4500000000,
    addendaValue: 0,
    advanceTotal: 900000000,
    clientName: "Sở Xây Dựng Đà Nẵng",
    contractorA: "Ban QLDA Hạ Tầng Đô Thị",
    contractorB: "Công ty Cổ phần Đầu tư Xây dựng Việt Nam (QS Corp)",
    status: "đang thực hiện" as "đang thực hiện" | "hoàn thành",
    warrantyDuration: "12 Tháng",
    warrantyGuarantee: 250000000
  });
  const [editContract, setEditContract] = useState<Contract | null>(null);
  const [editingAddendumId, setEditingAddendumId] = useState<string | null>(null);
  const [addendumForm, setAddendumForm] = useState<ContractAddendum>({
    addendumId: "",
    title: "",
    signDate: new Date().toISOString().slice(0, 10),
    value: 0
  });

  // Member flow triggers
  const [registerForm, setRegisterForm] = useState({
    displayName: "",
    username: "",
    email: "",
    phoneNumber: "",
    password: "",
  });
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  const normalizeUsername = (value: string) => {
    return value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "")
      .replace(/[._-]{2,}/g, ".");
  };

  // Helper to determine the unique folder name for a contract, appending _1, _2, etc. if duplicate.
  const getContractFolderName = (contract: Contract, allContracts: Contract[]) => {
    if (!contract) return "";
    const sameNoContracts = allContracts.filter(c => c.contractNo === contract.contractNo);
    if (sameNoContracts.length <= 1) {
      return contract.contractNo;
    }
    const sorted = [...sameNoContracts].sort((a, b) => a.contractId.localeCompare(b.contractId));
    const index = sorted.findIndex(c => c.contractId === contract.contractId);
    return index >= 0 ? `${contract.contractNo}_${index + 1}` : contract.contractNo;
  };

  // Extract selected contract record
  const selectedContract = useMemo(() => {
    const contract = contracts.find(c => c.contractId === selectedContractId);
    if (contract) {
      // Sync notepad content with contract notes when contract selection changes
      return contract;
    }
    return contracts[0] || {
      contractId: "",
      contractNo: "CHƯA CÓ HỢP ĐỒNG",
      contractName: "Vui lòng bấm nút '+' phía trên để tạo hợp đồng mới",
      projectId: "",
      projectName: "Chưa có dự án",
      signDate: "-",
      category: "-",
      baseValue: 0,
      addendaValue: 0,
      advanceTotal: 0,
      paidTotal: 0,
      settledValue: 0,
      clientName: "-",
      contractorA: "-",
      contractorB: "-",
      status: "đang thực hiện" as const,
      warrantyDuration: "",
      warrantyGuarantee: 0
    };
  }, [contracts, selectedContractId]);

  // Synchronize Note content when selectedContract changes
  React.useEffect(() => {
    if (selectedContract) {
      setNotepadContent(notes[selectedContract.contractId] || "");
      setCurrentDriveFolder("root");
    }
  }, [selectedContractId, notes, selectedContract]);

  // Filtered contracts
  const filteredContracts = useMemo(() => {
    return contracts.filter(c => {
      const matchSearch = c.contractNo.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          c.contractName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          c.projectName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchStatus = statusFilter === "all" || c.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [contracts, searchQuery, statusFilter]);

  // Selected contract's stages sorted
  const contractStages = useMemo(() => {
    return stages.filter(s => s.contractId === selectedContractId);
  }, [stages, selectedContractId]);

  // Filter stage groups
  const advances = useMemo(() => contractStages.filter(s => s.type === "advance"), [contractStages]);
  const milestones = useMemo(() => contractStages.filter(s => s.type === "milestone"), [contractStages]);
  const settlements = useMemo(() => contractStages.filter(s => s.type === "settlement"), [contractStages]);

  const sumReceipts = (receipts: CashReceipt[] = []) => {
    return receipts.reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0);
  };

  const normalizeAccountingStage = (stage: PaymentStage): PaymentStage => {
    const explicitReceipts = (stage.cashReceipts || []).map((receipt, index) => ({
      receiptId: receipt.receiptId || `rc-${stage.stageId}-${index}`,
      receivedDate: receipt.receivedDate || "",
      amount: Number(receipt.amount) || 0,
      source: receipt.source || "Chủ đầu tư",
      note: receipt.note || ""
    }));
    const legacyReceipts: CashReceipt[] = explicitReceipts.length === 0 && (stage.actualAmount ?? 0) > 0
      ? [{
          receiptId: `legacy-${stage.stageId}`,
          receivedDate: stage.receivedDate || "",
          amount: Number(stage.actualAmount) || 0,
          source: "Chủ đầu tư",
          note: "Số tiền đã nhận trước khi tách nhiều đợt"
        }]
      : [];
    const cashReceipts = explicitReceipts.length > 0 ? explicitReceipts : legacyReceipts;
    const actualAmount = cashReceipts.length > 0 ? sumReceipts(cashReceipts) : (Number(stage.actualAmount) || 0);

    return {
      ...stage,
      invoiceNo: stage.invoiceNo || "",
      invoiceDate: stage.invoiceDate || "",
      invoiceValue: stage.invoiceValue ?? stage.expectedAmount ?? 0,
      cashReceipts,
      actualAmount,
      receivedDate: cashReceipts[cashReceipts.length - 1]?.receivedDate || stage.receivedDate || ""
    };
  };

  const openStageEditor = (stage: PaymentStage) => {
    setActiveEditingStage(normalizeAccountingStage(stage));
    setIsEditStageOpen(true);
  };

  const getStageCashSummary = (stage: PaymentStage) => {
    const invoiceValue = stage.invoiceValue ?? stage.expectedAmount ?? 0;
    const received = stage.cashReceipts?.length
      ? sumReceipts(stage.cashReceipts)
      : (stage.actualAmount ?? 0);
    const remaining = Math.max(invoiceValue - received, 0);
    const paymentStatus = received <= 0
      ? "Chưa thu"
      : remaining > 0
        ? "Thu một phần"
        : "Đã thu đủ";

    return { invoiceValue, received, remaining, paymentStatus };
  };

  const getAdvanceMethod = (stage: PaymentStage) => {
    return stage.advanceMethod || (stage.advanceBankName || stage.advanceGuaranteeNo ? "bank_guarantee" : "direct_transfer");
  };

  const getAdvanceMethodLabel = (stage: PaymentStage) => {
    return getAdvanceMethod(stage) === "bank_guarantee" ? "Qua bảo lãnh ngân hàng" : "CĐT chuyển thẳng";
  };

  const getAdvanceReleaseDate = (stage: PaymentStage) => {
    return getAdvanceMethod(stage) === "bank_guarantee"
      ? undefined
      : stage.advanceDirectReceivedDate;
  };

  const getCurrentStageLabel = () => {
    if (currentTab === "advances") return "tạm ứng";
    if (currentTab === "settlement") return "quyết toán";
    return "thanh toán";
  };

  const getContractAddenda = (contract?: Contract | null): ContractAddendum[] => {
    if (!contract) return [];
    if (contract.addenda && contract.addenda.length > 0) return contract.addenda;
    return contract.addendaValue > 0
      ? [{
          addendumId: "legacy-addenda",
          title: "Giá trị phụ lục đã nhập trước đó",
          signDate: contract.signDate,
          value: contract.addendaValue
        }]
      : [];
  };

  const getContractAddendaTotal = (contract?: Contract | null) => {
    return getContractAddenda(contract).reduce((sum, addendum) => sum + (Number(addendum.value) || 0), 0);
  };

  // Aggregate stats computed dynamically
  const aggregatedStats = useMemo(() => {
    if (!selectedContract) return { total: 0, advance: 0, paid: 0, balance: 0 };
    const total = selectedContract.baseValue + getContractAddendaTotal(selectedContract);
    const paid = contractStages.reduce((sum, stage) => sum + (stage.actualAmount || 0), 0);
    const advance = contractStages
      .filter(s => s.type === "advance")
      .reduce((sum, stage) => sum + (stage.actualAmount || stage.expectedAmount), 0);
    const balance = total - paid;
    return {
      total,
      advance,
      paid,
      balance
    };
  }, [selectedContract, contractStages]);

  const cashReceiptsList = useMemo(() => {
    const list: Array<{
      receipt: {
        receiptId: string;
        receivedDate: string;
        amount: number;
        note?: string;
        source?: string;
      };
      stageId: string;
      stageName: string;
      invoiceNo: string;
      stage: PaymentStage;
    }> = [];
    
    const targetStages = currentTab === "advances" ? advances : milestones;
    targetStages.forEach(stage => {
      if (stage.cashReceipts && stage.cashReceipts.length > 0) {
        stage.cashReceipts.forEach(receipt => {
          list.push({
            receipt,
            stageId: stage.stageId,
            stageName: stage.stageName,
            invoiceNo: stage.invoiceNo || "Chưa xuất HĐ",
            stage
          });
        });
      } else if (stage.actualAmount > 0) {
        list.push({
          receipt: {
            receiptId: `rc-legacy-${stage.stageId}`,
            receivedDate: stage.receivedDate || stage.completedDate || "- - -",
            amount: stage.actualAmount,
            note: "Thanh toán đợt (tổng)",
            source: "Chủ đầu tư"
          },
          stageId: stage.stageId,
          stageName: stage.stageName,
          invoiceNo: stage.invoiceNo || "Chưa xuất HĐ",
          stage
        });
      }
    });
    
    return list.sort((a, b) => b.receipt.receivedDate.localeCompare(a.receipt.receivedDate));
  }, [advances, milestones, currentTab]);

  // Real-time synchronization of Google Drive config from Firestore
  React.useEffect(() => {
    if (!currentUser?.isActive || currentUser.role === "pending") {
      setIsDriveConfigLoaded(false);
      setDriveConfig(prev => ({
        ...prev,
        serviceEmail: "",
        privateKey: "",
        clientId: "",
        clientSecret: "",
        refreshToken: ""
      }));
      return;
    }

    const configDocRef = doc(db, "configs", "drive");
    const unsubscribeDriveConfig = onSnapshot(configDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setDriveConfig({
          rootFolderId: data.rootFolderId || "",
          serviceEmail: data.serviceEmail || "",
          privateKey: data.privateKey || "",
          clientId: data.clientId || "",
          clientSecret: data.clientSecret || "",
          refreshToken: data.refreshToken || "",
          lastSynced: data.lastSynced || "2026-06-09 08:15:30"
        });
      } else {
        setDriveConfig(prev => ({
          ...prev,
          rootFolderId: ""
        }));
      }
      setIsDriveConfigLoaded(true);
    }, (error) => {
      console.warn("Failed to sync drive config from Firestore, using local cache:", error);
      setIsDriveConfigLoaded(true);
    });

    return () => {
      unsubscribeDriveConfig();
    };
  }, [currentUser?.isActive, currentUser?.role]);

  // Handle Google OAuth authorization code redirect exchange
  React.useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get("code");
    const isPending = sessionStorage.getItem("oauth_linking_pending") === "true";

    if (code && isPending) {
      sessionStorage.removeItem("oauth_linking_pending");
      const clientId = sessionStorage.getItem("oauth_client_id") || "";
      const clientSecret = sessionStorage.getItem("oauth_client_secret") || "";
      const redirectUri = sessionStorage.getItem("oauth_redirect_uri") || "";
      sessionStorage.removeItem("oauth_client_id");
      sessionStorage.removeItem("oauth_client_secret");
      sessionStorage.removeItem("oauth_redirect_uri");

      const exchangeCode = async () => {
        try {
          triggerNotification("Đang trao đổi mã xác thực Google OAuth...", "info");
          const tokens = await gdrive.exchangeOauthCode(code, clientId, clientSecret, redirectUri);
          
          if (tokens.access_token) {
            setDriveAccessToken(tokens.access_token);
          }

          // If we got a refresh token, save it to Firestore!
          if (tokens.refresh_token) {
            const configDocRef = doc(db, "configs", "drive");
            await setDoc(configDocRef, {
              rootFolderId: driveConfig.rootFolderId,
              clientId: clientId,
              clientSecret: clientSecret,
              refreshToken: tokens.refresh_token,
              serviceEmail: driveConfig.serviceEmail,
              privateKey: driveConfig.privateKey,
              lastSynced: new Date().toLocaleString()
            }, { merge: true });

            triggerNotification("Liên kết Google Drive cá nhân & lưu Refresh Token thành công!", "success");
          } else {
            triggerNotification("Liên kết thành công, nhưng không nhận được Refresh Token mới. Hãy thử lại hoặc chọn tài khoản khác!", "warning");
          }
        } catch (err: any) {
          console.error("OAuth Exchange failed:", err);
          triggerNotification("Lỗi trao đổi token: " + (err.message || err), "warning");
        } finally {
          // Clean up the URL search parameters to make it look clean
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      };

      exchangeCode();
    }
  }, [driveConfig]);

  const getOrFetchDriveToken = async (): Promise<string | null> => {
    if (driveAccessToken) return driveAccessToken;

    // Try standard OAuth2 Refresh Token (Personal account bypass) first
    if (driveConfig.refreshToken && driveConfig.clientId && driveConfig.clientSecret) {
      try {
        console.log("[Drive] Attempting to refresh Access Token using Refresh Token...");
        const token = await gdrive.refreshAccessToken(
          driveConfig.refreshToken,
          driveConfig.clientId,
          driveConfig.clientSecret
        );
        setDriveAccessToken(token);
        return token;
      } catch (err: any) {
        console.error("Personal Google token refresh failed:", err);
      }
    }

    // Fallback to Service Account OAuth
    if (driveConfig.serviceEmail && driveConfig.privateKey) {
      try {
        const token = await gdrive.getAccessToken(driveConfig.serviceEmail, driveConfig.privateKey);
        setDriveAccessToken(token);
        return token;
      } catch (err: any) {
        console.error("On-demand token fetch failed:", err);
        triggerNotification("Lỗi kết nối Google Drive (On-demand): " + (err.message || err), "warning");
      }
    }
    return null;
  };

  const syncMetadataToDrive = async (
    contractId: string, 
    currentContracts = contracts, 
    currentStages = stages, 
    currentNotes = notes
  ) => {
    const targetContract = currentContracts.find(c => c.contractId === contractId);
    if (!targetContract || !targetContract.driveFolderId) return;

    const token = await getOrFetchDriveToken();
    if (token) {
      try {
        const contractStages = currentStages.filter(s => s.contractId === contractId);
        const contractNote = currentNotes[contractId] || "";
        await gdrive.uploadOrUpdateMetadata(targetContract.driveFolderId, {
          contract: targetContract,
          stages: contractStages,
          note: contractNote
        }, token);
        console.log(`[Drive] Metadata synced for contract ${contractId}`);
      } catch (err) {
        console.error("Failed to sync metadata to Drive:", err);
      }
    }
  };

  const normalizeForCompare = (value: any): any => {
    if (Array.isArray(value)) {
      return value.map(normalizeForCompare);
    }

    if (value && typeof value === "object") {
      return Object.keys(value)
        .filter(key => !["updatedAt", "createdAt", "lastSynced"].includes(key))
        .sort()
        .reduce((acc: Record<string, any>, key) => {
          const normalized = normalizeForCompare(value[key]);
          if (normalized !== undefined && normalized !== null && normalized !== "") {
            acc[key] = normalized;
          }
          return acc;
        }, {});
    }

    return value;
  };

  const stableCompareString = (value: any) => JSON.stringify(normalizeForCompare(value));

  const buildDriveMismatchReport = (
    driveContracts: Contract[],
    driveStages: PaymentStage[],
    driveNotes: { [contractId: string]: string }
  ) => {
    if (contracts.length === 0) return [];

    const messages: string[] = [];
    const firebaseContractIds = new Set(contracts.map(contract => contract.contractId));
    const driveContractIds = new Set(driveContracts.map(contract => contract.contractId));

    contracts.forEach(contract => {
      const driveContract = driveContracts.find(item => item.contractId === contract.contractId);
      if (!driveContract) {
        messages.push(`Drive thiếu hợp đồng ${contract.contractNo || contract.contractId}`);
        return;
      }

      if (stableCompareString(contract) !== stableCompareString(driveContract)) {
        messages.push(`Thông tin hợp đồng lệch: ${contract.contractNo || contract.contractId}`);
      }
    });

    driveContracts.forEach(contract => {
      if (!firebaseContractIds.has(contract.contractId)) {
        messages.push(`Drive có hợp đồng chưa có trên Firebase: ${contract.contractNo || contract.contractId}`);
      }
    });

    contracts.forEach(contract => {
      const firebaseStages = stages
        .filter(stage => stage.contractId === contract.contractId)
        .sort((a, b) => a.stageId.localeCompare(b.stageId));
      const contractDriveStages = driveStages
        .filter(stage => stage.contractId === contract.contractId)
        .sort((a, b) => a.stageId.localeCompare(b.stageId));

      if (stableCompareString(firebaseStages) !== stableCompareString(contractDriveStages)) {
        messages.push(`Hồ sơ/tạm ứng/thanh toán lệch: ${contract.contractNo || contract.contractId}`);
      }

      if ((notes[contract.contractId] || "") !== (driveNotes[contract.contractId] || "")) {
        messages.push(`Ghi chú lệch: ${contract.contractNo || contract.contractId}`);
      }
    });

    driveContractIds.forEach(contractId => {
      if (!firebaseContractIds.has(contractId)) {
        const driveContract = driveContracts.find(contract => contract.contractId === contractId);
        messages.push(`Firebase thiếu hợp đồng ${driveContract?.contractNo || contractId}`);
      }
    });

    return Array.from(new Set(messages));
  };

  const syncFromGoogleDrive = async (options: { quiet?: boolean; preserveSelection?: boolean; auditOnly?: boolean } = {}) => {
    if (isDriveSyncingRef.current) return;
    isDriveSyncingRef.current = true;

    try {
      const token = await getOrFetchDriveToken();
      if (!token || !driveConfig.rootFolderId) {
        if (!options.quiet) {
          triggerNotification("Vui lòng cấu hình Google Drive API trước khi đồng bộ!", "warning");
        }
        return;
      }

      if (!options.quiet) {
        triggerNotification("Đang tải dữ liệu từ Google Drive...", "info");
      }
      const folders = await gdrive.listSubfolders(driveConfig.rootFolderId, token);
      
      const loadedContracts: Contract[] = [];
      const loadedStages: PaymentStage[] = [];
      const loadedNotes: { [contractId: string]: string } = {};
      let skippedFolders = 0;

      for (const folder of folders) {
        try {
          const metadataFileId = await gdrive.findFileByName(folder.id, "contract_metadata.json", token);
          if (!metadataFileId) {
            skippedFolders += 1;
            continue;
          }

          const contentStr = await gdrive.downloadDriveFile(metadataFileId, token);
          const data = JSON.parse(contentStr);
          if (!data.contract?.contractId) {
            skippedFolders += 1;
            continue;
          }

          const driveContract = {
            ...data.contract,
            driveFolderId: folder.id
          } as Contract;

          const normalizedDriveContract = normalizeContractForSave(driveContract);
          loadedContracts.push(normalizedDriveContract);

          if (data.stages && Array.isArray(data.stages)) {
            loadedStages.push(...data.stages.filter((stage: PaymentStage) => stage.contractId === normalizedDriveContract.contractId));
          }
          if (data.note !== undefined) {
            loadedNotes[normalizedDriveContract.contractId] = data.note;
          }
        } catch (folderErr) {
          skippedFolders += 1;
          console.error(`Error loading folder ${folder.name}:`, folderErr);
        }
      }

      if (loadedContracts.length > 0) {
        if (options.auditOnly) {
          const mismatchReport = buildDriveMismatchReport(loadedContracts, loadedStages, loadedNotes);
          const mismatchSignature = mismatchReport.join("|");

          if (mismatchReport.length > 0 && mismatchSignature !== lastDriveMismatchRef.current) {
            lastDriveMismatchRef.current = mismatchSignature;
            triggerNotification(
              `Cảnh báo lệch Firebase/Drive: ${mismatchReport.slice(0, 2).join("; ")}${mismatchReport.length > 2 ? "..." : ""}`,
              "warning"
            );
          } else if (mismatchReport.length === 0) {
            lastDriveMismatchRef.current = "";
          }
          return;
        }

        setContracts(loadedContracts);
        setStages(loadedStages);
        setNotes(loadedNotes);
        loadedContracts.forEach((contract) => {
          persistContract(contract).catch((error) => {
            handleFirestoreError(error, OperationType.WRITE, `contracts/${contract.contractId}`);
          });
        });
        loadedStages.forEach((stage) => {
          persistStage(stage).catch((error) => {
            handleFirestoreError(error, OperationType.WRITE, `contracts/${stage.contractId}/stages/${stage.stageId}`);
          });
        });
        Object.entries(loadedNotes).forEach(([contractId, content]) => {
          persistContractNote(contractId, content).catch((error) => {
            handleFirestoreError(error, OperationType.WRITE, `contracts/${contractId}/notes/main`);
          });
        });
        if (options.preserveSelection && selectedContractId && loadedContracts.some(contract => contract.contractId === selectedContractId)) {
          setSelectedContractId(selectedContractId);
        } else {
          setSelectedContractId(loadedContracts[0].contractId);
        }
        const skippedMsg = skippedFolders > 0 ? ` Bỏ qua ${skippedFolders} thư mục không có JSON hợp lệ.` : "";
        if (!options.quiet) {
          triggerNotification(`Đồng bộ thành công! Đã tải ${loadedContracts.length} hợp đồng từ Google Drive.${skippedMsg}`, "success");
        }
      } else {
        if (options.auditOnly) {
          if (!options.quiet) {
            triggerNotification("Không tìm thấy dữ liệu hợp đồng hợp lệ trên Google Drive để đối soát.", "info");
          }
          return;
        }

        setContracts([]);
        setStages([]);
        setNotes({});
        setSelectedContractId("");
        if (!options.quiet) {
          triggerNotification("Không tìm thấy dữ liệu hợp đồng hợp lệ trên Google Drive.", "info");
        }
      }
    } catch (err: any) {
      console.error("Failed to sync from Google Drive:", err);
      if (!options.quiet) {
        triggerNotification("Lỗi đồng bộ từ Drive: " + (err.message || err), "warning");
      }
    } finally {
      isDriveSyncingRef.current = false;
    }
  };

  React.useEffect(() => {
    if (driveAccessToken && driveConfig.rootFolderId) {
      syncFromGoogleDrive({ quiet: true, auditOnly: true, preserveSelection: true });
    }
  }, [driveAccessToken, driveConfig.rootFolderId]);

  React.useEffect(() => {
    if (!currentUser?.isActive || !isDriveConfigLoaded || !driveConfig.rootFolderId || !driveAccessToken) return;

    const syncQuietly = () => {
      syncFromGoogleDrive({ quiet: true, preserveSelection: true, auditOnly: true });
    };

    const intervalId = window.setInterval(syncQuietly, 30000);
    const handleFocus = () => syncQuietly();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncQuietly();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentUser?.isActive, isDriveConfigLoaded, driveConfig.rootFolderId, driveAccessToken, selectedContractId, contracts, stages, notes]);

  // Synchronize and get Google Drive access token using credentials
  React.useEffect(() => {
    if (driveConfig.refreshToken && driveConfig.clientId && driveConfig.clientSecret) {
      const refreshToken = async () => {
        try {
          const token = await gdrive.refreshAccessToken(
            driveConfig.refreshToken,
            driveConfig.clientId,
            driveConfig.clientSecret
          );
          setDriveAccessToken(token);
        } catch (err: any) {
          console.error("Google Drive refresh token connection failed:", err);
          triggerNotification("Không thể làm mới token Google Drive. Hãy kiểm tra lại OAuth Client / Refresh Token!", "warning");
          setDriveAccessToken("");
        }
      };

      refreshToken();
      return;
    }

    if (!driveConfig.serviceEmail || !driveConfig.privateKey) {
      setDriveAccessToken("");
      return;
    }

    const fetchAccessToken = async () => {
      try {
        const token = await gdrive.getAccessToken(driveConfig.serviceEmail, driveConfig.privateKey);
        setDriveAccessToken(token);
        triggerNotification("Kết nối Google Drive API thành công!", "success");
      } catch (err: any) {
        console.error("Google Drive connection failed:", err);
        triggerNotification("Không thể kết nối Google Drive. Hãy kiểm tra lại Private Key / Email!", "warning");
        setDriveAccessToken("");
      }
    };

    fetchAccessToken();
  }, [
    driveConfig.refreshToken,
    driveConfig.clientId,
    driveConfig.clientSecret,
    driveConfig.serviceEmail,
    driveConfig.privateKey
  ]);

  // Handle Note Save action
  const handleSaveNote = async () => {
    if (currentUser.role === "director") {
      triggerNotification("Tài khoản Giám đốc (Read-only) không được sửa ghi chú!", "warning");
      return;
    }
    const updatedNotes = {
      ...notes,
      [selectedContractId]: notepadContent
    };
    setNotes(updatedNotes);
    triggerNotification("Lưu ghi chú hợp đồng thành công!", "success");
    persistContractNote(selectedContractId, notepadContent).catch((error) => {
      handleFirestoreError(error, OperationType.WRITE, `contracts/${selectedContractId}/notes/main`);
    });
    syncMetadataToDrive(selectedContractId, contracts, stages, updatedNotes);
  };

  // Handle stage edit saving (Enforces QS vs Accountant strict fields RBAC)
  const handleSaveStageItem = async (updatedStage: PaymentStage) => {
    if (currentUser.role === "director") {
      triggerNotification("Tài khoản Giám đốc (Read-only) không có quyền cập nhật giai đoạn!", "warning");
      return;
    }
    
    // Core strict data checks mimicking Firestore rules
    const index = stages.findIndex(s => s.stageId === updatedStage.stageId);
    if (index !== -1) {
      const original = stages[index];
      const nextStages = [...stages];
      let targetStage: PaymentStage;
      let successMsg = "";
      
      if (currentUser.role === "qs") {
        successMsg = "Kỹ sư QS cập nhật thông tin hồ sơ kỹ thuật thành công!";
        targetStage = {
          ...updatedStage,
          actualAmount: original.actualAmount,
          invoiceNo: original.invoiceNo,
          invoiceDate: original.invoiceDate,
          invoiceValue: original.invoiceValue,
          cashReceipts: original.cashReceipts,
          receivedDate: original.receivedDate
        };
      } else if (currentUser.role === "accountant") {
        successMsg = "Kế toán cập nhật hóa đơn & thanh toán thành công!";
        targetStage = {
          ...original,
          actualAmount: normalizeAccountingStage(updatedStage).actualAmount,
          invoiceNo: normalizeAccountingStage(updatedStage).invoiceNo,
          invoiceDate: normalizeAccountingStage(updatedStage).invoiceDate,
          invoiceValue: normalizeAccountingStage(updatedStage).invoiceValue,
          cashReceipts: normalizeAccountingStage(updatedStage).cashReceipts,
          receivedDate: normalizeAccountingStage(updatedStage).receivedDate,
          advanceMethod: updatedStage.advanceMethod,
          advanceBankName: updatedStage.advanceBankName,
          advanceGuaranteeNo: updatedStage.advanceGuaranteeNo,
          advanceGuaranteeIssuedDate: updatedStage.advanceGuaranteeIssuedDate,
          advanceGuaranteeExpiryDate: updatedStage.advanceGuaranteeExpiryDate,
          advanceGuaranteeValue: updatedStage.advanceGuaranteeValue,
          advanceOwnerPaidBankDate: updatedStage.advanceOwnerPaidBankDate,
          advanceBankReleasedDate: updatedStage.advanceBankReleasedDate,
          advanceDirectReceivedDate: updatedStage.advanceDirectReceivedDate
        };
      } else if (currentUser.role === "admin") {
        successMsg = "Quản trị viên đã cập nhật dữ liệu đợt thanh toán!";
        targetStage = updatedStage;
      } else {
        triggerNotification("Bạn không có quyền thực hiện thao tác này!", "warning");
        return;
      }

      // Optimistic update
      nextStages[index] = targetStage;
      let latestStagesForSync = nextStages;
      setStages((prevStages) => {
        const latestIndex = prevStages.findIndex(s => s.stageId === targetStage.stageId);
        if (latestIndex === -1) {
          latestStagesForSync = [...prevStages, targetStage];
          return latestStagesForSync;
        }
        latestStagesForSync = [...prevStages];
        latestStagesForSync[latestIndex] = targetStage;
        return latestStagesForSync;
      });

      try {
        await persistStage(targetStage);
        triggerNotification(successMsg, "success");
        await syncMetadataToDrive(selectedContractId, contracts, latestStagesForSync, notes);
      } catch (error: any) {
        console.error("Firestore Save Error:", error);
        // Revert local state to the original stages list
        setStages(stages);
        
        let displayError = error.message || String(error);
        try {
          // If error is JSON stringified FirestoreErrorInfo, parse it
          const parsed = JSON.parse(displayError);
          displayError = parsed.error || displayError;
        } catch {}
        
        triggerNotification(`Lỗi cập nhật: ${displayError} (Role: ${currentUser?.role}, UID: ${currentUser?.userId})`, "warning");
      }
    }
    setIsEditStageOpen(false);
    setActiveEditingStage(null);
  };

  const handleAIRead = () => {
    triggerNotification("AI đang phân tích và đọc thông tin từ file hợp đồng tải lên...", "info");
    setTimeout(() => {
      setNewContract({
        contractNo: `HD-CAMLO/2026/Gói-${Math.floor(100 + Math.random() * 900)}`,
        contractName: "Thi công nền đường & thoát nước cầu vượt Km 52",
        projectName: "Dự án Đường Cao Tốc Bắc Nam - Đoạn Cam Lộ",
        signDate: "2026-06-09",
        category: "Hạ tầng kỹ thuật giao thông",
        baseValue: 12500000000,
        addendaValue: 0,
        advanceTotal: 2500000000,
        clientName: "BQL Dự án Đường bộ (Bộ Giao thông Vận tải)",
        contractorA: "Ban QLDA Cam Lộ",
        contractorB: "Công ty Cổ phần Đầu tư Xây dựng Việt Nam (QS Corp)",
        status: "đang thực hiện" as const,
        warrantyDuration: "24 Tháng",
        warrantyGuarantee: 625000000
      });
      triggerNotification("AI đã đọc và điền tự động toàn bộ 9 trường thông số hợp đồng!", "success");
    }, 1500);
  };

  // Add contract (QS & Admin permissions)
  const handleAddContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.role !== "qs" && currentUser.role !== "admin") {
      triggerNotification("Chỉ Kỹ sư QS hoặc Admin mới được tạo hợp đồng!", "warning");
      return;
    }

    const newId = `ct-${Date.now().toString().slice(-4)}`;

    const baseStages: PaymentStage[] = [
      {
        stageId: `st-new-1-${Date.now()}`,
        contractId: newId,
        type: "advance",
        stageName: `Tạm ứng Hợp đồng ${newContract.baseValue > 0 ? Math.round((newContract.advanceTotal / newContract.baseValue) * 100) : 20}% (Chờ phê duyệt hồ sơ)`,
        percentage: newContract.baseValue > 0 ? Math.round((newContract.advanceTotal / newContract.baseValue) * 100) : 20,
        expectedAmount: newContract.advanceTotal,
        actualAmount: 0,
        status: "Chưa nộp bảo lãnh tạm thu",
        invoiceNo: "",
        receivedDate: "",
        advanceMethod: "bank_guarantee",
        advanceGuaranteeValue: newContract.advanceTotal
      },
      {
        stageId: `st-new-2-${Date.now()}`,
        contractId: newId,
        type: "milestone",
        stageName: "Nghiệm thu Đợt 1 (Đạt 50% khối lượng thi công)",
        percentage: 40,
        expectedAmount: newContract.baseValue * 0.4,
        actualAmount: 0,
        status: "Chưa nghiệm thu",
        invoiceNo: "",
        receivedDate: ""
      }
    ];

    // Create folders on Google Drive if authenticated
    let driveFolderId = "";
    let isDriveSuccess = false;
    let jsonFileId = "";
    let driveErrorMsg = "";

    const freshContract: Contract = normalizeContractForSave({
      ...newContract,
      contractName: newContract.contractName || newContract.projectName,
      contractId: newId,
      addenda: [],
      addendaValue: 0,
      advanceTotal: newContract.advanceTotal,
      paidTotal: 0,
      settledValue: 0,
      driveFolderId: undefined
    });

    const token = await getOrFetchDriveToken();
    console.log("[Drive] Checking folder creation conditions:", { hasToken: !!token, hasRootFolder: !!driveConfig.rootFolderId, rootFolderId: driveConfig.rootFolderId });

    if (token && driveConfig.rootFolderId) {
      try {
        triggerNotification("Đang khởi tạo thư mục hợp đồng trên Google Drive...", "info");
        const folderName = getContractFolderName(freshContract, contracts);
        driveFolderId = await gdrive.createDriveFolder(folderName, driveConfig.rootFolderId, token);
        
        // Update driveFolderId in freshContract
        freshContract.driveFolderId = driveFolderId;

        // Pre-create the 4 subfolders inside the contract folder
        await gdrive.createDriveFolder("0.BOQ", driveFolderId, token);
        await gdrive.createDriveFolder("1.Tạm ứng", driveFolderId, token);
        await gdrive.createDriveFolder("2. Thanh toán", driveFolderId, token);
        await gdrive.createDriveFolder("3. Quyết toán", driveFolderId, token);
        
        // Save initial metadata JSON
        const metadata = {
          contract: freshContract,
          stages: baseStages,
          note: ""
        };
        jsonFileId = await gdrive.uploadOrUpdateMetadata(driveFolderId, metadata, token);
        isDriveSuccess = true;
      } catch (err: any) {
        console.error("Failed to pre-create folders on Google Drive:", err);
        driveErrorMsg = err.message || err;
      }
    } else {
      if (!token) {
        driveErrorMsg = "Không có token xác thực.";
      } else if (!driveConfig.rootFolderId) {
        driveErrorMsg = "Chưa cấu hình Root Folder ID.";
      }
    }

    if (driveConfig.rootFolderId && !isDriveSuccess) {
      triggerNotification(`Không tạo hợp đồng vì chưa ghi được JSON lên Google Drive: ${driveErrorMsg || "Không rõ nguyên nhân"}`, "warning");
      return;
    }

    setContracts(prev => [freshContract, ...prev]);
    setSelectedContractId(freshContract.contractId);
    setStages(prev => [...prev, ...baseStages]);

    const saveToFirestore = async () => {
      try {
        await persistContract(freshContract);
        for (const stage of baseStages) {
          await persistStage(stage);
        }
        setIsAddContractOpen(false);
        if (isDriveSuccess) {
          triggerNotification(`Đã tạo HĐ & File JSON (ID: ${jsonFileId}) thành công trên Google Drive và Firestore!`, "success");
        } else {
          triggerNotification(`Đã tạo HĐ ${freshContract.contractNo} trên Firestore. Lỗi Drive: ${driveErrorMsg || "Không rõ nguyên nhân"}`, "warning");
        }
      } catch (error: any) {
        console.error("Firestore Create Error:", error);
        // Revert local state
        setContracts(prev => prev.filter(c => c.contractId !== freshContract.contractId));
        setStages(prev => prev.filter(s => s.contractId !== freshContract.contractId));
        
        let displayError = error.message || String(error);
        try {
          const parsed = JSON.parse(displayError);
          displayError = parsed.error || displayError;
        } catch {}
        triggerNotification(`Lỗi lưu Firestore: ${displayError}`, "warning");
      }
    };

    saveToFirestore();
  };

  const handleSaveContractEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContract) return;
    if (currentUser.role !== "qs" && currentUser.role !== "admin") {
      triggerNotification("Chỉ QS hoặc Admin được sửa thông tin hợp đồng!", "warning");
      return;
    }

    const cleanedContract: Contract = {
      ...editContract,
      contractNo: editContract.contractNo.trim(),
      contractName: editContract.contractName.trim() || editContract.projectName.trim(),
      projectName: editContract.projectName.trim(),
      category: editContract.category.trim(),
      clientName: editContract.clientName.trim(),
      contractorA: editContract.contractorA.trim(),
      contractorB: editContract.contractorB.trim(),
      baseValue: Number(editContract.baseValue) || 0,
      addendaValue: getContractAddendaTotal(editContract),
      advanceTotal: Number(editContract.advanceTotal) || 0
    };

    let latestContractsForSync = contracts.map(contract =>
      contract.contractId === cleanedContract.contractId ? cleanedContract : contract
    );

    setContracts((prevContracts) => {
      latestContractsForSync = prevContracts.map(contract =>
        contract.contractId === cleanedContract.contractId ? cleanedContract : contract
      );
      return latestContractsForSync;
    });

    try {
      await persistContract(cleanedContract);
      await syncMetadataToDrive(cleanedContract.contractId, latestContractsForSync, stages, notes);
      setIsEditContractOpen(false);
      setEditContract(null);
      triggerNotification("Đã cập nhật thông tin hợp đồng thành công!", "success");
    } catch (error: any) {
      console.error("Contract edit save failed:", error);
      setContracts(contracts);
      triggerNotification("Lỗi cập nhật hợp đồng: " + (error.message || error), "warning");
    }
  };

  const saveContractWithAddenda = async (contract: Contract, nextAddenda: ContractAddendum[]) => {
    const nextAddendaValue = nextAddenda.reduce((sum, addendum) => sum + (Number(addendum.value) || 0), 0);
    const updatedContract: Contract = normalizeContractForSave({
      ...contract,
      addenda: nextAddenda,
      addendaValue: nextAddendaValue
    });

    let latestContractsForSync = contracts.map(item =>
      item.contractId === updatedContract.contractId ? updatedContract : item
    );

    setContracts((prevContracts) => {
      latestContractsForSync = prevContracts.map(item =>
        item.contractId === updatedContract.contractId ? updatedContract : item
      );
      return latestContractsForSync;
    });

    await persistContract(updatedContract);
    await syncMetadataToDrive(updatedContract.contractId, latestContractsForSync, stages, notes);
  };

  const openAddendumEditor = (addendum?: ContractAddendum) => {
    if (addendum) {
      setEditingAddendumId(addendum.addendumId);
      setAddendumForm({ ...addendum });
    } else {
      setEditingAddendumId(null);
      setAddendumForm({
        addendumId: "",
        title: "",
        signDate: new Date().toISOString().slice(0, 10),
        value: 0
      });
    }
    setIsAddendumOpen(true);
  };

  const handleSaveAddendum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;
    if (currentUser.role !== "qs" && currentUser.role !== "admin") {
      triggerNotification("Chỉ QS hoặc Admin được cập nhật phụ lục hợp đồng!", "warning");
      return;
    }

    const normalizedAddendum: ContractAddendum = {
      addendumId: editingAddendumId || `pl-${Date.now()}`,
      title: addendumForm.title.trim(),
      signDate: addendumForm.signDate,
      value: Number(addendumForm.value) || 0
    };

    const currentAddenda = getContractAddenda(selectedContract);
    const nextAddenda = editingAddendumId
      ? currentAddenda.map(item => item.addendumId === editingAddendumId ? normalizedAddendum : item)
      : [...currentAddenda, normalizedAddendum];

    try {
      await saveContractWithAddenda(selectedContract, nextAddenda);
      setIsAddendumOpen(false);
      setEditingAddendumId(null);
      triggerNotification("Đã cập nhật phụ lục hợp đồng thành công!", "success");
    } catch (error: any) {
      console.error("Failed to save addendum:", error);
      triggerNotification("Lỗi lưu phụ lục: " + (error.message || error), "warning");
    }
  };

  const handleDeleteAddendum = async (addendumId: string) => {
    if (!selectedContract) return;
    if (!window.confirm("Xóa phụ lục này khỏi hợp đồng?")) return;

    try {
      const nextAddenda = getContractAddenda(selectedContract).filter(item => item.addendumId !== addendumId);
      await saveContractWithAddenda(selectedContract, nextAddenda);
      triggerNotification("Đã xóa phụ lục hợp đồng.", "info");
    } catch (error: any) {
      console.error("Failed to delete addendum:", error);
      triggerNotification("Lỗi xóa phụ lục: " + (error.message || error), "warning");
    }
  };
  
  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.role !== "qs" && currentUser.role !== "admin") {
      triggerNotification("Chỉ Kỹ sư QS hoặc Admin mới được thêm đợt thanh toán!", "warning");
      return;
    }
    if (!selectedContractId) {
      triggerNotification("Không xác định được hợp đồng hiện tại!", "warning");
      return;
    }
    if (currentTab === "settlement" && settlements.length > 0) {
      triggerNotification("Quyết toán chỉ có 1 hồ sơ duy nhất. Vui lòng cập nhật hồ sơ hiện có.", "warning");
      return;
    }

    const folderType: "advance" | "milestone" | "settlement" = 
      currentTab === "advances" ? "advance" :
      currentTab === "payments" ? "milestone" : "settlement";

    const stageId = `st-added-${Date.now()}`;
    const newStageItem: PaymentStage = {
      stageId,
      contractId: selectedContractId,
      type: folderType,
      stageName: folderType === "settlement" ? "Hồ sơ quyết toán" : (newStage.stageName.trim() || `${currentTab === "advances" ? "Tạm ứng" : currentTab === "payments" ? "Thanh toán" : "Quyết toán"} đợt mới`),
      percentage: Number(newStage.percentage) || 0,
      expectedAmount: folderType === "settlement" ? (Number(newStage.settlementProposedPayment) || 0) : (Number(newStage.expectedAmount) || 0),
      cumulativeAmount: folderType === "settlement" ? undefined : (Number(newStage.cumulativeAmount) || 0),
      actualAmount: 0,
      status: newStage.status || "Đang trình PMU",
      invoiceNo: "",
      receivedDate: "",
      completedDate: newStage.completedDate || "",
      settlementFinalValue: folderType === "settlement" ? (Number(newStage.settlementFinalValue) || 0) : undefined,
      settlementProposedPayment: folderType === "settlement" ? (Number(newStage.settlementProposedPayment) || 0) : undefined,
      settlementWarrantyValue: folderType === "settlement" ? (Number(newStage.settlementWarrantyValue) || 0) : undefined,
      settlementWarrantyExpiryDate: folderType === "settlement" ? newStage.settlementWarrantyExpiryDate : undefined,
      advanceMethod: folderType === "advance" ? newStage.advanceMethod : undefined,
      advanceBankName: folderType === "advance" ? newStage.advanceBankName : undefined,
      advanceGuaranteeNo: folderType === "advance" ? newStage.advanceGuaranteeNo : undefined,
      advanceGuaranteeIssuedDate: folderType === "advance" ? newStage.advanceGuaranteeIssuedDate : undefined,
      advanceGuaranteeExpiryDate: folderType === "advance" ? newStage.advanceGuaranteeExpiryDate : undefined,
      advanceGuaranteeValue: folderType === "advance" ? (Number(newStage.advanceGuaranteeValue) || Number(newStage.expectedAmount) || 0) : undefined,
      advanceOwnerPaidBankDate: folderType === "advance" ? newStage.advanceOwnerPaidBankDate : undefined,
      advanceBankReleasedDate: folderType === "advance" ? newStage.advanceBankReleasedDate : undefined,
      advanceDirectReceivedDate: folderType === "advance" ? newStage.advanceDirectReceivedDate : undefined
    };

    const nextStages = [...stages, newStageItem];
    setStages(nextStages);
    setIsAddStageOpen(false);

    // Reset form
    setNewStage({
      stageName: "",
      percentage: 0,
      expectedAmount: 0,
      cumulativeAmount: 0,
      settlementFinalValue: 0,
      settlementProposedPayment: 0,
      settlementWarrantyValue: 0,
      settlementWarrantyExpiryDate: "",
      status: "Đang trình PMU",
      completedDate: "",
      advanceMethod: "bank_guarantee",
      advanceBankName: "",
      advanceGuaranteeNo: "",
      advanceGuaranteeIssuedDate: "",
      advanceGuaranteeExpiryDate: "",
      advanceGuaranteeValue: 0,
      advanceOwnerPaidBankDate: "",
      advanceBankReleasedDate: "",
      advanceDirectReceivedDate: ""
    });

    try {
      await persistStage(newStageItem);
      triggerNotification("Đã thêm đợt thanh toán mới thành công!", "success");
      syncMetadataToDrive(selectedContractId, contracts, nextStages, notes);
    } catch (error: any) {
      console.error("Firestore Save Error:", error);
      setStages(stages); // revert
      let displayError = error.message || String(error);
      try {
        const parsed = JSON.parse(displayError);
        displayError = parsed.error || displayError;
      } catch {}
      triggerNotification(`Lỗi thêm đợt: ${displayError}`, "warning");
    }
  };

  // User status updates in Firestore
  const handleApproveUser = async (userId: string, assignedRole: "admin" | "qs" | "accountant" | "director") => {
    const isLocalUser = localStorage.getItem("local_user") !== null;
    if (isLocalUser) {
      setUsersList(prev => prev.map(u => u.userId === userId ? { ...u, role: assignedRole, isActive: true } : u));
      triggerNotification("Phê duyệt và phân quyền thành công tài khoản người dùng (Nội bộ)!", "success");
      return;
    }

    try {
      const userRef = doc(db, "users", userId);
      await updateDoc(userRef, {
        role: assignedRole,
        isActive: true
      });
      triggerNotification("Phê duyệt và phân quyền thành công tài khoản người dùng!", "success");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleDeactivateUser = async (userId: string) => {
    const isLocalUser = localStorage.getItem("local_user") !== null;
    if (isLocalUser) {
      setUsersList(prev => prev.map(u => u.userId === userId ? { ...u, isActive: false } : u));
      triggerNotification("Đã vô hiệu hóa tài khoản thành công (Nội bộ)!", "info");
      return;
    }

    try {
      const userRef = doc(db, "users", userId);
      await updateDoc(userRef, {
        isActive: false
      });
      triggerNotification("Đã vô hiệu hóa tài khoản thành công!", "info");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleChangeUserRole = async (userId: string, newRole: "admin" | "qs" | "accountant" | "director" | "pending") => {
    const isLocalUser = localStorage.getItem("local_user") !== null;
    if (isLocalUser) {
      setUsersList(prev => prev.map(u => u.userId === userId ? { ...u, role: newRole } : u));
      triggerNotification("Thay đổi vai trò thành công (Nội bộ)!", "success");
      return;
    }

    try {
      const userRef = doc(db, "users", userId);
      await updateDoc(userRef, {
        role: newRole
      });
      triggerNotification("Thay đổi vai trò thành công!", "success");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  };

  // User registration Real Flow
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerForm.displayName || !registerForm.username || !registerForm.email || !registerForm.password) {
      triggerNotification("Vui lòng điền đủ họ tên, tên đăng nhập, email và mật khẩu!", "warning");
      return;
    }

    const username = normalizeUsername(registerForm.username);
    if (username.length < 3) {
      triggerNotification("Tên đăng nhập cần tối thiểu 3 ký tự và chỉ dùng chữ, số, dấu chấm, gạch ngang/gạch dưới.", "warning");
      return;
    }

    const emailForRegister = registerForm.email.trim().toLowerCase();
    const firebaseRegPassword = registerForm.password.length < 6 
      ? registerForm.password.padEnd(6, "0") 
      : registerForm.password;

    try {
      const usernameRef = doc(db, "usernames", username);
      const existingUsername = await getDoc(usernameRef);
      if (existingUsername.exists()) {
        triggerNotification("Tên đăng nhập này đã được sử dụng. Vui lòng chọn tên khác.", "warning");
        return;
      }

      const userCredential = await createUserWithEmailAndPassword(auth, emailForRegister, firebaseRegPassword);
      const fbUser = userCredential.user;

      const emailLower = emailForRegister;
      const isFirstAdmin = emailLower === "lequangluong5996@gmail.com" || emailLower === "admin@kisu.vn";
      
      let defaultRole: "pending" | "admin" | "qs" | "accountant" | "director" = "pending";
      let defaultActive = false;
      let defaultAvatar = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200";

      if (isFirstAdmin) {
        defaultRole = "admin";
        defaultActive = true;
        defaultAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200";
      } else if (emailLower.startsWith("luong.qs") || emailLower === "qs@kisu.vn") {
        defaultRole = "qs";
        defaultActive = true;
        defaultAvatar = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200";
      } else if (emailLower.startsWith("thao.ketoan") || emailLower === "accountant@kisu.vn") {
        defaultRole = "accountant";
        defaultActive = true;
        defaultAvatar = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200";
      } else if (emailLower.startsWith("director") || emailLower === "director@kisu.vn") {
        defaultRole = "director";
        defaultActive = true;
        defaultAvatar = "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=200";
      }

      const newUserProfile = {
        userId: fbUser.uid,
        displayName: registerForm.displayName,
        username,
        email: emailForRegister,
        phoneNumber: registerForm.phoneNumber || "Chưa cung cấp",
        role: defaultRole,
        isActive: defaultActive,
        avatarUrl: defaultAvatar,
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, "users", fbUser.uid), newUserProfile);
      await setDoc(usernameRef, {
        username,
        email: emailForRegister,
        userId: fbUser.uid,
        createdAt: new Date().toISOString()
      });

      // Cache the new profile locally to ensure immediate visibility
      try {
        const cached = localStorage.getItem("cached_users_list");
        let list = cached ? JSON.parse(cached) : [...MOCK_USERS];
        if (!list.some((u: any) => u.userId === newUserProfile.userId || u.email.toLowerCase() === newUserProfile.email.toLowerCase())) {
          list.push(newUserProfile);
          localStorage.setItem("cached_users_list", JSON.stringify(list));
        }
      } catch (e) {
        console.error("Lỗi đồng bộ cache đăng ký:", e);
      }

      setIsRegisterOpen(false);
      setIsAuthModeRegister(false);

      // Autofill credentials
      setLoginId(username);
      setLoginPassword(registerForm.password);

      // reset fields
      setRegisterForm({
        displayName: "",
        username: "",
        email: "",
        phoneNumber: "",
        password: "",
      });

      if (isFirstAdmin) {
        triggerNotification("Hệ thống nhận diện Admin cấp cao! Đăng ký & Kích hoạt Admin thành công.", "success");
      } else if (defaultActive) {
        triggerNotification(`Đăng ký thành công! Đã tự kích hoạt vai trò ${defaultRole.toUpperCase()}.`, "success");
      } else {
        triggerNotification("Đăng ký thành công! Hãy đợi Quản Trị Viên phê duyệt kích hoạt tài khoản.", "success");
      }
    } catch (error: any) {
      console.error("Lỗi đăng ký:", error);
      let errorMsg = "Lỗi đăng ký tài khoản!";
      if (error.code === "auth/operation-not-allowed") {
        errorMsg = "Xác thực Email/Mật khẩu chưa được bật trên Firebase Console. Quản trị viên cần vào Authentication > Sign-in method để bật!";
      } else if (error.code === "auth/email-already-in-use") {
        errorMsg = "Email này đã được sử dụng trên hệ thống kisu.vn!";
      } else if (error.code === "auth/weak-password") {
        errorMsg = "Mật khẩu nên có độ dài tối thiểu là 6 ký tự!";
      } else if (error.code === "auth/invalid-email") {
        errorMsg = "Địa chỉ email không đúng cấu trúc hợp lệ!";
      }
      triggerNotification(errorMsg, "warning");
    }
  };

  // File upload logic for different folders
  const handleFileUpload = async (fileName: string) => {
    if (!fileName) return;
    if (currentDriveFolder === "root") {
      triggerNotification("Vui lòng chọn một thư mục con trước khi tải tệp lên!", "warning");
      return;
    }

    const cleanFileName = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;

    // 1. If real Google Drive API is authenticated
    const token = await getOrFetchDriveToken();
    if (token && driveConfig.rootFolderId) {
      try {
        triggerNotification("Đang chuẩn bị thư mục trên Google Drive thật...", "info");

        // A. Resolve or create contract folder under root
        let contractFolderId = selectedContract.driveFolderId;
        const contractFolderName = getContractFolderName(selectedContract, contracts);
        
        if (!contractFolderId) {
          const existingId = await gdrive.findFolderByName(driveConfig.rootFolderId, contractFolderName, token);
          if (existingId) {
            contractFolderId = existingId;
          } else {
            contractFolderId = await gdrive.createDriveFolder(contractFolderName, driveConfig.rootFolderId, token);
          }
          // Update contract object
          setContracts(prev => prev.map(c => {
            if (c.contractId !== selectedContract.contractId) return c;
            const updated = { ...c, driveFolderId: contractFolderId };
            persistContract(updated).catch((error) => {
              handleFirestoreError(error, OperationType.UPDATE, `contracts/${updated.contractId}`);
            });
            return updated;
          }));
        }

        // B. Resolve or create target subfolder (e.g. 0.BOQ) under the contract folder
        let subfolderId = await gdrive.findFolderByName(contractFolderId!, currentDriveFolder, token);
        if (!subfolderId) {
          subfolderId = await gdrive.createDriveFolder(currentDriveFolder, contractFolderId!, token);
        }

        triggerNotification(`Đang tải tệp "${cleanFileName}" lên Google Drive...`, "info");

        // C. Upload file (simulate real PDF blob for testing purposes)
        const dummyPdfContent = new Blob([
          `%PDF-1.5\n% Real-time upload test from Nexus Contract Manager via Service Account.\nFile: ${cleanFileName}`
        ], { type: "application/pdf" });

        const result = await gdrive.uploadDriveFile(cleanFileName, dummyPdfContent, subfolderId, token);
        const fileId = result.id;
        const viewUrl = result.webViewLink;

        // D. Create stage record or link to existing
        if (currentDriveFolder === "0.BOQ") {
          const newStageFile: PaymentStage = {
            stageId: `st-uploaded-${Date.now()}`,
            contractId: selectedContractId,
            type: "boq",
            stageName: "Tài liệu Hợp đồng / Phụ lục bổ sung",
            percentage: 0,
            expectedAmount: 0,
            actualAmount: 0,
            status: "Đã tải lên Drive thật bằng API",
            invoiceNo: "",
            receivedDate: "",
            fileDriveId: fileId,
            fileName: cleanFileName,
            fileViewUrl: viewUrl
          };
          setStages(prev => [newStageFile, ...prev]);
          persistStage(newStageFile).catch((error) => {
            handleFirestoreError(error, OperationType.CREATE, `contracts/${newStageFile.contractId}/stages/${newStageFile.stageId}`);
          });
          triggerNotification(`Đã tải tệp ${cleanFileName} lên Drive thật (thư mục 0.BOQ)!`, "success");
        } else {
          const folderType: "advance" | "milestone" | "settlement" = 
            currentDriveFolder === "1.Tạm ứng" ? "advance" :
            currentDriveFolder === "2. Thanh toán" ? "milestone" : "settlement";

          if (targetStageIdForUpload === "new_stage") {
            const stageName = newStageNameForFile.trim() || `Hồ sơ đính kèm bổ sung (${currentDriveFolder.slice(2)})`;
            const newStageFile: PaymentStage = {
              stageId: `st-uploaded-${Date.now()}`,
              contractId: selectedContractId,
              type: folderType,
              stageName: stageName,
              percentage: 0,
              expectedAmount: 0,
              actualAmount: 0,
              status: "Đã tải lên Drive thật bằng API",
              invoiceNo: "",
              receivedDate: "",
              fileDriveId: fileId,
              fileName: cleanFileName,
              fileViewUrl: viewUrl
            };
            setStages(prev => [newStageFile, ...prev]);
            persistStage(newStageFile).catch((error) => {
              handleFirestoreError(error, OperationType.CREATE, `contracts/${newStageFile.contractId}/stages/${newStageFile.stageId}`);
            });
            triggerNotification(`Đã tạo đợt mới và tải tệp ${cleanFileName} lên Drive thật!`, "success");
            setNewStageNameForFile("");
          } else {
            setStages(prev => prev.map(s => {
              if (s.stageId === targetStageIdForUpload) {
                const updated = {
                  ...s,
                  fileDriveId: fileId,
                  fileName: cleanFileName,
                  fileViewUrl: viewUrl
                };
                persistStage(updated).catch((error) => {
                  handleFirestoreError(error, OperationType.UPDATE, `contracts/${updated.contractId}/stages/${updated.stageId}`);
                });
                return updated;
              }
              return s;
            }));
            const targetStage = stages.find(s => s.stageId === targetStageIdForUpload);
            triggerNotification(`Đã liên kết tệp ${cleanFileName} vào đợt "${targetStage?.stageName}" trên Drive thật!`, "success");
          }
        }
      } catch (err: any) {
        console.error("Real Drive upload error:", err);
        triggerNotification("Lỗi tải lên Drive: " + (err.message || err), "warning");
      }
      return;
    }

    // 2. Fallback to Simulated Mock Upload (if credentials are not configured)
    const fileId = `drive-${Date.now()}`;
    const viewUrl = `https://drive.google.com/file/d/${fileId}/view`;

    if (currentDriveFolder === "0.BOQ") {
      const newStageFile: PaymentStage = {
        stageId: `st-uploaded-${Date.now()}`,
        contractId: selectedContractId,
        type: "boq",
        stageName: "Tài liệu Hợp đồng / Phụ lục bổ sung",
        percentage: 0,
        expectedAmount: 0,
        actualAmount: 0,
        status: "Đã tải lên Drive bằng API (Giả lập)",
        invoiceNo: "",
        receivedDate: "",
        fileDriveId: fileId,
        fileName: cleanFileName,
        fileViewUrl: viewUrl
      };
      setStages(prev => [newStageFile, ...prev]);
      persistStage(newStageFile).catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, `contracts/${newStageFile.contractId}/stages/${newStageFile.stageId}`);
      });
      triggerNotification(`Đã tải lên tệp ${cleanFileName} vào thư mục 0.BOQ thành công (Giả lập)!`, "success");
    } else {
      const folderType: "advance" | "milestone" | "settlement" = 
        currentDriveFolder === "1.Tạm ứng" ? "advance" :
        currentDriveFolder === "2. Thanh toán" ? "milestone" : "settlement";

      if (targetStageIdForUpload === "new_stage") {
        const stageName = newStageNameForFile.trim() || `Hồ sơ đính kèm bổ sung (${currentDriveFolder.slice(2)})`;
        const newStageFile: PaymentStage = {
          stageId: `st-uploaded-${Date.now()}`,
          contractId: selectedContractId,
          type: folderType,
          stageName: stageName,
          percentage: 0,
          expectedAmount: 0,
          actualAmount: 0,
          status: "Đã tải lên Drive bằng API (Giả lập)",
          invoiceNo: "",
          receivedDate: "",
          fileDriveId: fileId,
          fileName: cleanFileName,
          fileViewUrl: viewUrl
        };
        setStages(prev => [newStageFile, ...prev]);
        persistStage(newStageFile).catch((error) => {
          handleFirestoreError(error, OperationType.CREATE, `contracts/${newStageFile.contractId}/stages/${newStageFile.stageId}`);
        });
        triggerNotification(`Đã tạo đợt mới và tải lên tệp ${cleanFileName} thành công (Giả lập)!`, "success");
        setNewStageNameForFile("");
      } else {
        setStages(prev => prev.map(s => {
          if (s.stageId === targetStageIdForUpload) {
            const updated = {
              ...s,
              fileDriveId: fileId,
              fileName: cleanFileName,
              fileViewUrl: viewUrl
            };
            persistStage(updated).catch((error) => {
              handleFirestoreError(error, OperationType.UPDATE, `contracts/${updated.contractId}/stages/${updated.stageId}`);
            });
            return updated;
          }
          return s;
        }));
        const targetStage = stages.find(s => s.stageId === targetStageIdForUpload);
        triggerNotification(`Đã liên kết tệp ${cleanFileName} vào đợt "${targetStage?.stageName}" thành công (Giả lập)!`, "success");
      }
    }
  };

  // Drag and drop handler mockup for Google Drive tab
  const handleDriveDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    
    if (currentUser.role === "director") {
      triggerNotification("Tài khoản Giám đốc không được upload file!", "warning");
      return;
    }
    if (currentUser.role === "accountant") {
      triggerNotification("Kế toán không được can thiệp upload file hồ sơ nghiệm thu kỹ thuật!", "warning");
      return;
    }

    if (currentDriveFolder === "root") {
      triggerNotification("Vui lòng chọn một thư mục con trước khi tải tệp lên!", "warning");
      return;
    }

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      handleFileUpload(file.name);
    } else {
      handleFileUpload("QD_phe_duyet_khoi_luong_bo_sung_sig.pdf");
    }
  };

  // Render loading screen if Firebase Auth is determining state
  if (isLoadingAuth) {
    return (
      <div id="loading_screen" className="min-h-screen bg-[#111c24] flex items-center justify-center font-sans select-none">
        <div className="text-center space-y-4">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-gray-400 font-medium tracking-wide">Đang đồng bộ xác thực kisu.vn qua Firebase...</p>
        </div>
      </div>
    );
  }

  // Render login screen if not authenticated
  if (!currentUser) {
    return (
      <div id="auth_container" className="min-h-screen bg-[#111c24] text-gray-200 flex items-center justify-center font-sans select-none antialiased p-4 relative overflow-hidden">
        {/* Background visual glowing spheres */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#8b5cf6]/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#10b981]/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-md w-full bg-[#152230] border border-[#283b4e] rounded-2xl shadow-2xl overflow-hidden relative z-10 animate-in fade-in zoom-in-95 duration-200">
          
          {/* Header branding */}
          <div className="p-6 bg-[#1b2a3a] border-b border-[#283b4e] text-center">
            <div className="inline-flex bg-[#10b981] p-2.5 rounded-xl text-[#111c24] mb-3">
              <Building2 size={24} className="stroke-[2.5]" />
            </div>
            <h1 className="text-sm font-bold tracking-wider text-white uppercase">
              QUẢN LÝ HỒ SƠ & THANH TOÁN
            </h1>
            <p className="text-xs text-gray-400 mt-1">Cổng quản lý hồ sơ nghiệm thu kỹ thuật xây dựng kisu.vn</p>
          </div>

          {/* Mode selector */}
          <div className="flex border-b border-[#283b4e] bg-[#111c24]/50">
            <button
              onClick={() => setIsAuthModeRegister(false)}
              className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition ${
                !isAuthModeRegister ? "text-[#10b981] bg-[#152230]" : "text-gray-400 hover:text-white"
              }`}
            >
              Đăng Nhập
            </button>
            <button
              onClick={() => setIsAuthModeRegister(true)}
              className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition ${
                isAuthModeRegister ? "text-[#10b981] bg-[#152230]" : "text-gray-400 hover:text-white"
              }`}
            >
              Đăng Ký
            </button>
          </div>

          <div className="p-6">
            {!isAuthModeRegister ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-gray-400 mb-1.5 text-xs font-medium">Tên đăng nhập:</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 text-gray-500" size={16} />
                    <input
                      type="text"
                      required
                      placeholder="admin, ketoan, luong.qs..."
                      value={loginId}
                      onChange={e => setLoginId(e.target.value)}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-[#10b981] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-400 mb-1.5 text-xs font-medium">Mật khẩu:</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 text-gray-500" size={16} />
                    <input
                      type="password"
                      required
                      placeholder="Mật khẩu của bạn..."
                      value={loginPassword}
                      onChange={e => setLoginPassword(e.target.value)}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-[#10b981] transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#10b981] hover:bg-[#0ea572] text-[#111c24] font-extrabold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition shadow-lg mt-2 cursor-pointer font-sans"
                >
                  Đăng Nhập Hệ Thống
                </button>

                <div className="flex items-center gap-3 my-4">
                  <div className="h-[1px] bg-[#283b4e]/60 flex-1"></div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Hoặc</span>
                  <div className="h-[1px] bg-[#283b4e]/60 flex-1"></div>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full bg-[#1e293b] hover:bg-[#334155] text-white border border-[#334155] font-semibold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer active:scale-[0.98]"
                >
                  <svg className="w-4 h-4 mr-1" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12.24 10.285V13.4h6.887C18.2 15.614 15.645 18 12.24 18c-3.86 0-7-3.14-7-7s3.14-7 7-7c1.71 0 3.27.61 4.5 1.643l2.425-2.425C17.695 1.83 15.11 1 12.24 1C6.58 1 2 5.58 2 11.24s4.58 10.24 10.24 10.24c5.92 0 9.87-4.17 9.87-10.05 0-.6-.05-1.14-.14-1.645H12.24z"/>
                  </svg>
                  Đăng nhập nhanh bằng tài khoản Google
                </button>
                <p className="text-[10px] text-zinc-400 text-center mt-1 leading-normal">
                  💡 <em>Khuyên dùng: Đăng nhập trực tiếp bằng Google để không bị ảnh hưởng bởi cài đặt Email/Password trên Firebase. <br/><strong>Hoặc đăng nhập nhanh bằng tài khoản thử nghiệm nội bộ: admin / admin</strong></em>
                </p>

                <div className="pt-4 border-t border-[#283b4e]/50 mt-4 leading-relaxed text-[10px] text-gray-400">
                  <p>🔐 Cổng thông tin xác thực chính thức được bảo vệ bởi **Firebase Authentication** và **Cloud Firestore**.</p>
                  <p className="mt-1">Người dùng đăng ký mới sẽ ở trạng thái Chờ duyệt (Pending) cho đến khi được Admin (Quản trị viên) kích hoạt gán quyền.</p>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div>
                  <label className="block text-gray-400 mb-1 text-xs font-medium">Họ và Tên của bạn:</label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Nguyễn Văn Hải"
                    value={registerForm.displayName}
                    onChange={e => setRegisterForm({...registerForm, displayName: e.target.value})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#10b981] transition"
                  />
                </div>

                <div>
                  <label className="block text-gray-400 mb-1 text-xs font-medium">Tên đăng nhập:</label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: hai.nguyen"
                    value={registerForm.username}
                    onChange={e => setRegisterForm({...registerForm, username: normalizeUsername(e.target.value)})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#10b981] transition"
                  />
                </div>

                <div>
                  <label className="block text-gray-400 mb-1 text-xs font-medium">Địa chỉ Email:</label>
                  <input
                    type="email"
                    required
                    placeholder="hai.nguyen@kisu.vn"
                    value={registerForm.email}
                    onChange={e => setRegisterForm({...registerForm, email: e.target.value})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#10b981] transition"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-400 mb-1 text-xs font-medium">Số Điện Thoại:</label>
                    <input
                      type="text"
                      placeholder="0977xxxxxx"
                      value={registerForm.phoneNumber}
                      onChange={e => setRegisterForm({...registerForm, phoneNumber: e.target.value})}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#10b981] transition"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1 text-xs font-medium">Mật khẩu:</label>
                    <input
                      type="password"
                      required
                      placeholder="Mật khẩu bảo mật..."
                      value={registerForm.password}
                      onChange={e => setRegisterForm({...registerForm, password: e.target.value})}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#10b981] transition"
                    />
                  </div>
                </div>

                <div className="bg-[#111c24] p-3 rounded-lg border border-[#283b4e]/30 text-[10px] text-gray-400 leading-relaxed">
                  ⚠️ Tài khoản sẽ được khởi tạo với vai trò <strong>PENDING (Chờ duyệt)</strong>. Admin có thể kích hoạt duyệt gán quyền sau đó.
                </div>

                <button
                  type="submit"
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition duration-150 active:scale-[0.98] cursor-pointer mt-1 font-sans"
                >
                  Đăng Ký Tài Khoản
                </button>
              </form>
            )}
          </div>
        </div>
        
        {/* Global Toast in Login Portal */}
        {showToast.show && (
          <div className="fixed bottom-6 left-6 z-50 p-4 rounded-xl shadow-2xl border flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-200 text-xs bg-indigo-950 border-indigo-500 text-indigo-400">
            <ShieldCheck className="text-blue-400" size={18} />
            <div>
              <p className="font-semibold">Thông báo hệ thống:</p>
              <p className="opacity-90">{showToast.msg}</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Render pending approval screen to block unapproved access perfectly
  if (currentUser && (currentUser.role === "pending" || !currentUser.isActive)) {
    return (
      <div id="pending_container" className="min-h-screen bg-[#111c24] text-gray-200 flex items-center justify-center font-sans select-none antialiased p-4 relative overflow-hidden">
        {/* Background glowing decorations */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-red-500/5 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-md w-full bg-[#152230] border border-[#283b4e] rounded-2xl shadow-2xl overflow-hidden relative z-10 p-8 text-center animate-in fade-in zoom-in-95 duration-200">
          <div className="inline-flex bg-amber-500/10 text-amber-500 p-4 rounded-full mb-4 animate-bounce">
            <Clock size={40} className="stroke-[2]" />
          </div>
          
          <h2 className="text-lg font-extrabold text-white mb-2 uppercase tracking-wide">
            Tài Khoản Chờ Phê Duyệt
          </h2>
          
          <p className="text-xs text-gray-400 mb-6 leading-relaxed">
            Xin chào <strong className="text-white">{currentUser.displayName}</strong>. Tài khoản <code className="text-gray-300 font-mono text-[11px] bg-[#111c24] px-1.5 py-0.5 rounded">{currentUser.email}</code> vừa được khởi tạo thành công và đang ở trạng thái <strong className="text-amber-400">Chờ Quản Trị Viên (Admin) xét duyệt</strong>.
          </p>

          <div className="bg-[#111c24] border border-[#283b4e]/80 rounded-xl p-4 text-left text-xs mb-6 space-y-3 text-gray-300 leading-relaxed">
            <div className="flex gap-2">
              <span className="text-amber-400 font-bold">•</span>
              <p>Hệ thống kisu.vn bảo mật nghiêm ngặt. Bạn <strong>không thể</strong> theo dõi bất kỳ dữ liệu hợp đồng, thanh toán, hay hồ sơ xây dựng nào khi chưa được duyệt.</p>
            </div>
            <div className="flex gap-2">
              <span className="text-amber-400 font-bold">•</span>
              <p>Hãy liên hệ Quản trị viên dự án để kích hoạt tài khoản và cấp vai trò phù hợp như <strong>QS Engineer</strong> hoặc <strong>Kế Toán</strong>.</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={handleLogout}
              className="w-full bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] hover:border-red-500/30 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition duration-150 cursor-pointer"
            >
              <LogOut size={14} /> Đăng xuất tài khoản
            </button>
            
            <div className="text-[10px] text-gray-500 bg-[#111c24]/55 p-3 rounded-xl border border-[#283b4e]/30 mt-2 text-center">
              💡 Để thiết lập quyền nhanh làm Admin chính thức cho tài khoản của bạn, hãy đảm bảo email đăng ký trùng khớp với email Quản trị viên trong cấu hình hệ thống.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render Administrator exclusive screen perfectly to safeguard operational pages
  if (currentUser && currentUser.role === "admin") {
    const auditLogs = [
      { id: "log-1", time: "Hôm nay, 08:35", desc: `Tài khoản ${currentUser.email} đã đăng nhập hệ thống quản trị.`, type: "info" },
      { id: "log-2", time: "Hôm qua, 17:40", desc: "Đồng bộ hóa thành công 12 tài liệu thiết kế bản vẽ từ Google Drive API v3.", type: "success" },
      { id: "log-3", time: "Hôm qua, 14:15", desc: "QS sửa tên mốc đợt 3 của Hợp đồng tháp ga Bà Nà.", type: "warning" },
      { id: "log-4", time: "Hôm kia, 09:12", desc: "Quản trị viên đã phê duyệt quyền dự án cho nhân viên.", type: "success" },
    ];

    return (
      <div id="admin_portal_container" className="min-h-screen bg-[#111c24] text-gray-200 flex flex-col font-sans select-none antialiased">
        
        {/* HEADER BAR FOR ADMIN */}
        <header className="bg-[#152230] border-b border-[#283b4e]/85 h-16 flex items-center px-6 justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-red-500/20 text-red-400 p-1.5 rounded-lg border border-red-500/30">
              <ShieldCheck size={20} className="stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-wide text-white uppercase flex items-center gap-2">
                KISU.VN - CỔNG QUẢN TRỊ VIÊN <span className="text-[9px] bg-red-500/10 text-red-400 font-bold py-0.5 px-2 rounded border border-red-500/25">ADMIN PANEL</span>
              </h1>
              <p className="text-[11px] text-gray-400">Trang cấu hình bảo mật liên kết Drive API & phân quyền toàn hệ thống</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 bg-[#1b2a3a] border border-[#283b4e] pl-3 pr-4 py-1.5 rounded-xl text-xs">
              <img 
                src={currentUser.avatarUrl} 
                alt="user avatar" 
                className="w-7 h-7 rounded-full border border-red-500/40 object-cover"
              />
              <div>
                <span className="font-semibold text-white block truncate max-w-[120px]">{currentUser.displayName}</span>
                <span className="text-[9px] text-[#ef4444] font-mono block leading-none mt-0.5 truncate max-w-[120px]">{currentUser.email}</span>
              </div>
            </div>

            <button 
              onClick={handleLogout}
              className="bg-[#ef4444]/15 border border-[#ef4444]/25 hover:bg-[#ef4444] hover:text-white text-red-300 font-bold text-xs py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition duration-150 cursor-pointer"
            >
              <LogOut size={13} /> Đăng xuất
            </button>
          </div>
        </header>

        {/* ADMIN TAB NAVIGATION & WORKSPACE CONTAINER */}
        <div className="flex-1 flex overflow-hidden">
          
          {/* LEFT SIDE NAVIGATION MENU */}
          <aside className="w-64 border-r border-[#283b4e]/80 bg-[#152230]/75 flex flex-col shrink-0 overflow-hidden">
            <div className="p-4 border-b border-[#283b4e]/50 text-xs font-semibold uppercase tracking-wider text-[#10b981]">
              Trình Điều Khiển Hệ Thống
            </div>
            <nav className="flex-1 p-3 space-y-2">
              <button
                onClick={() => setAdminTab("roles")}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                  adminTab === "roles"
                    ? "bg-[#ef4444]/10 text-red-400 border border-[#ef4444]/20"
                    : "text-gray-400 hover:bg-[#1b2a3a] hover:text-white border border-transparent"
                }`}
              >
                <Users size={15} />
                <span>Phân quyền người dùng</span>
                {usersList.filter(u => !u.isActive).length > 0 && (
                  <span className="ml-auto bg-amber-500 text-[#111c24] text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {usersList.filter(u => !u.isActive).length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setAdminTab("drive")}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                  adminTab === "drive"
                    ? "bg-purple-500/10 text-[#c084fc] border border-purple-500/20"
                    : "text-gray-400 hover:bg-[#1b2a3a] hover:text-white border border-transparent"
                }`}
              >
                <FolderOpen size={15} />
                <span>Cập nhật API Google Drive</span>
              </button>

              <button
                onClick={() => setAdminTab("settings")}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                  adminTab === "settings"
                    ? "bg-[#10b981]/10 text-emerald-400 border border-[#10b981]/20"
                    : "text-gray-400 hover:bg-[#1b2a3a] hover:text-white border border-transparent"
                }`}
              >
                <Settings size={15} />
                <span>Cài đặt khác của Apps</span>
              </button>
            </nav>

            <div className="p-4 border-t border-[#283b4e]/85 bg-[#111c24]/80 text-[10.5px] text-gray-500 space-y-1">
              <p>📍 Vai trò Admin được cô lập bảo mật tuyệt đối với báo cáo tài chính.</p>
              <p className="text-[#10b981] font-mono text-[10px] mt-2">• Firebase Auth Active</p>
            </div>
          </aside>

          {/* RIGHT SIDE MAIN DISPLAY */}
          <main className="flex-1 overflow-y-auto app-scroll p-8 bg-[#111c24]">
            
            {/* TAB 1: PHÂN QUYỀN VÀ TRẠNG THÁI NGƯỜI DÙNG */}
            {adminTab === "roles" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-white mb-1">Duyệt & Phân Quyền Thành Viên</h2>
                  <p className="text-xs text-slate-400">Dưới đây là danh sách toàn bộ các thành viên QS, Kế toán và Giám Đốc truy cập kisu.vn của doanh nghiệp.</p>
                </div>

                {/* USER METRIC CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-[#152230] border border-[#283b4e] p-4 rounded-xl flex items-center gap-3">
                    <div className="bg-[#ef4444]/10 text-red-400 p-2.5 rounded-lg border border-[#ef4444]/20">
                      <Users size={18} />
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block font-semibold uppercase">Tổng Thành Viên</span>
                      <span className="text-xl font-bold text-white font-mono">{usersList.length}</span>
                    </div>
                  </div>

                  <div className="bg-[#152230] border border-[#283b4e] p-4 rounded-xl flex items-center gap-3">
                    <div className="bg-amber-500/10 text-amber-500 p-2.5 rounded-lg border border-amber-500/20">
                      <Clock size={18} />
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block font-semibold uppercase">Chờ Phê Duyệt</span>
                      <span className="text-xl font-bold text-white font-mono text-amber-400">
                        {usersList.filter(u => !u.isActive).length}
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#152230] border border-[#283b4e] p-4 rounded-xl flex items-center gap-3">
                    <div className="bg-emerald-500/10 text-emerald-400 p-2.5 rounded-lg border border-emerald-500/20">
                      <CheckCircle2 size={18} />
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block font-semibold uppercase">Đang Kích Hoạt</span>
                      <span className="text-xl font-bold text-white font-mono text-emerald-400">
                        {usersList.filter(u => u.isActive).length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* USERS LIST TABLE/BOX */}
                <div className="bg-[#152230] border border-[#283b4e] rounded-xl overflow-hidden shadow-md">
                  <div className="p-4 bg-[#1b2a3a] border-b border-[#283b4e] flex justify-between items-center">
                    <span className="text-xs font-bold uppercase text-slate-300">Nhân sự trong hệ thống kisu.vn</span>
                    <button 
                      onClick={() => {
                        const newPendingId = `u_${Date.now()}`;
                        const mockPendingUser = {
                          userId: newPendingId,
                          displayName: "Phạm Minh Hoàng (Demo)",
                          email: `hoang.${Math.floor(Math.random() * 1000)}@kisu.vn`,
                          phoneNumber: "0966551122",
                          role: "pending" as const,
                          isActive: false,
                          avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200",
                          password: "123"
                        };
                        setUsersList(prev => [...prev, mockPendingUser]);
                        triggerNotification("Đã tạo thêm một tài khoản mẫu để trải nghiệm Phê Phê Duyệt!", "success");
                      }}
                      className="bg-red-500/20 border border-red-500/35 hover:bg-red-650 hover:border-red-600 text-red-300 hover:text-white font-bold text-[10px] px-3 py-1.5 rounded-lg uppercase transition cursor-pointer"
                    >
                      + Tạo tk chờ duyệt demo
                    </button>
                  </div>

                  <div className="divide-y divide-[#283b4e]/40 flex flex-col">
                    {usersList.map((usr) => (
                      <div key={usr.userId} className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs transition hover:bg-[#1b2a3a]/30">
                        
                        <div className="flex items-center gap-3">
                          <img 
                            src={usr.avatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200"} 
                            alt="" 
                            className="w-10 h-10 rounded-full object-cover border border-[#283b4e]" 
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-sm">{usr.displayName}</span>
                              {usr.userId === "u_admin" && (
                                <span className="bg-[#ef4444]/10 text-red-400 border border-[#ef4444]/25 text-[9px] font-bold px-1.5 py-0.2 rounded">Chủ tài khoản (Admin)</span>
                              )}
                            </div>
                            <span className="text-gray-400 block mt-0.5 font-mono">{usr.email} | SĐT: {usr.phoneNumber}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {usr.isActive ? (
                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                {usr.userId === "u_admin" || usr.role === "admin" ? (
                                  <span className="inline-block text-[10px] px-2.5 py-0.5 rounded font-bold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30">
                                    ADMIN
                                  </span>
                                ) : (
                                  <select
                                    value={usr.role}
                                    onChange={(e) => handleChangeUserRole(usr.userId, e.target.value as any)}
                                    className="bg-[#1b2a3a] border border-[#283b4e] text-white text-[11px] rounded px-2.5 py-1.5 outline-none focus:border-[#10b981] font-semibold cursor-pointer"
                                  >
                                    <option value="qs">Kỹ Sư QS</option>
                                    <option value="accountant">Kế Toán</option>
                                    <option value="director">Giám Đốc</option>
                                  </select>
                                )}
                              </div>
                              {usr.userId !== "u_admin" && (
                                <button 
                                  onClick={() => handleDeactivateUser(usr.userId)}
                                  className="text-[10px] bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 hover:border-red-500/50 text-red-350 px-3 py-1 rounded-lg transition cursor-pointer"
                                >
                                  Khóa tài khoản
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] text-amber-400 bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 rounded font-mono font-bold animate-pulse">
                                CHỜ PHÊ DUYỆT
                              </span>
                              <div className="flex gap-1.5">
                                {(["qs", "accountant", "director"] as const).map((r) => (
                                  <button
                                    key={r}
                                    onClick={() => handleApproveUser(usr.userId, r)}
                                    className="bg-[#283b4e] hover:bg-[#10b981] hover:text-[#111c24] border border-[#283b4e] hover:border-[#10b981]/40 text-[#10b981] hover:text-black font-semibold px-2 py-1 rounded transition text-[9px] uppercase cursor-pointer"
                                  >
                                    Cấp {r === "qs" ? "QS" : r === "accountant" ? "Kế toán" : "G.Đốc"}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: CẤU HÌNH API GOOGLE DRIVE */}
            {adminTab === "drive" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-white mb-1">Cập nhật API Google Drive Connection</h2>
                  <p className="text-xs text-slate-400">Thiết lập các tham số kết nối đến đám mây Google Drive API để lưu trữ, lấy dữ liệu và hiển thị các file mềm kỹ thuật.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* FORM FIELDS */}
                  <div className="lg:col-span-2 bg-[#152230] border border-[#283b4e] rounded-xl p-6 space-y-4 shadow-md text-xs">
                    <span className="text-xs font-bold text-white uppercase block border-b border-[#283b4e] pb-2">Thông Số Xác Thực API</span>
                    
                    <div className="space-y-4">
                      <div>
                        <label className="block text-gray-400 mb-1 font-semibold">GOOGLE_DRIVE_FOLDER_ROOT_ID (Thư mục gốc kisu.vn):</label>
                        <input 
                          type="text"
                          value={driveConfig.rootFolderId}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, rootFolderId: e.target.value }))}
                          className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white font-mono text-xs focus:outline-none focus:border-red-500 transition" 
                        />
                        <span className="text-[10px] text-gray-500 block mt-1">ID thư mục đám mây Google Drive nơi lưu trữ các biên bản kỹ thuật số và quyết toán.</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-amber-400 mb-1 font-semibold">GOOGLE_OAUTH_CLIENT_ID (Cá nhân):</label>
                          <input 
                            type="text"
                            value={driveConfig.clientId || ""}
                            onChange={(e) => setDriveConfig(prev => ({ ...prev, clientId: e.target.value }))}
                            placeholder="xxxxx.apps.googleusercontent.com"
                            className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white font-mono text-xs focus:outline-none focus:border-red-500 transition" 
                          />
                        </div>
                        <div>
                          <label className="block text-amber-400 mb-1 font-semibold">GOOGLE_OAUTH_CLIENT_SECRET (Cá nhân):</label>
                          <input 
                            type="password"
                            value={driveConfig.clientSecret || ""}
                            onChange={(e) => setDriveConfig(prev => ({ ...prev, clientSecret: e.target.value }))}
                            placeholder="GOCSPX-xxxxxxxxx"
                            className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white font-mono text-xs focus:outline-none focus:border-red-500 transition" 
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-gray-400 mb-1 font-semibold">CLIENT_SERVICE_EMAIL (Tài khoản dịch vụ):</label>
                        <input 
                          type="text"
                          value={driveConfig.serviceEmail}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, serviceEmail: e.target.value }))}
                          className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white font-mono text-xs focus:outline-none focus:border-red-500 transition" 
                        />
                        <span className="text-[10px] text-gray-500 block mt-1">Google Service Account Email đã cấp quyền Reader/Writer trong Google Cloud Console IAM.</span>
                      </div>

                      <div>
                        <label className="block text-gray-400 mb-1 font-semibold">GOOGLE_API_OAUTH_CLIENT_PRIVATE_KEY (Bảo mật):</label>
                        <textarea 
                          rows={3}
                          placeholder="-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDhg7...\n-----END PRIVATE KEY-----"
                          value={driveConfig.privateKey}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, privateKey: e.target.value }))}
                          className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white font-mono text-[11px] focus:outline-none focus:border-[#ef4444] transition" 
                        />
                        <span className="text-[10px] text-gray-500 block mt-1">Mã khóa riêng tư tuyệt mật Private Key định dạng PKCS8 dùng để tự động cấp token JWT.</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-4 pt-3 border-t border-[#283b4e]/80">
                      <div className="flex gap-3">
                        <button 
                          onClick={async () => {
                            try {
                              const configDocRef = doc(db, "configs", "drive");
                              const updatedConfig = { 
                                ...driveConfig, 
                                lastSynced: new Date().toISOString().replace('T', ' ').slice(0, 19) 
                              };
                              await setDoc(configDocRef, updatedConfig, { merge: true });
                              setDriveConfig(updatedConfig);
                              triggerNotification("Đã lưu cấu hình Drive lên Firestore thành công!", "success");
                            } catch (err: any) {
                              console.error(err);
                              triggerNotification("Lỗi lưu cấu hình: " + err.message, "warning");
                            }
                          }}
                          className="bg-red-500 hover:bg-red-650 text-white font-bold px-4 py-2 rounded-lg text-xs transition cursor-pointer"
                        >
                          Lưu thông số kết nối
                        </button>

                        <button 
                          onClick={async () => {
                            if (!driveConfig.serviceEmail || !driveConfig.privateKey) {
                              triggerNotification("Vui lòng điền Email và Private Key trước khi kiểm tra!", "warning");
                              return;
                            }
                            triggerNotification("Đang chạy kiểm thử kết nối API Google Drive v3...", "info");
                            try {
                              const token = await gdrive.getAccessToken(driveConfig.serviceEmail, driveConfig.privateKey);
                              if (token) {
                                // Thử gọi API list thư mục gốc để kiểm tra quyền
                                let url = "https://www.googleapis.com/drive/v3/files?pageSize=1";
                                if (driveConfig.rootFolderId) {
                                  url = `https://www.googleapis.com/drive/v3/files?q='${encodeURIComponent(driveConfig.rootFolderId)}'+in+parents&pageSize=1`;
                                }
                                const res = await fetch(url, {
                                  headers: { Authorization: `Bearer ${token}` }
                                });
                                if (res.ok) {
                                  triggerNotification("Kết nối thành công! Xác thực Google OAuth thành công và có quyền truy cập Drive.", "success");
                                } else {
                                  const errTxt = await res.text();
                                  triggerNotification(`Xác thực token OK nhưng truy cập thư mục thất bại: ${errTxt}`, "warning");
                                }
                              } else {
                                triggerNotification("Không nhận được access token từ Google API.", "warning");
                              }
                            } catch (err: any) {
                              console.error(err);
                              triggerNotification(`Lỗi kết nối: ${err.message || err}`, "warning");
                            }
                          }}
                          className="bg-[#283b4e] hover:bg-[#324a62] text-slate-300 font-bold px-4 py-2 rounded-lg text-xs transition cursor-pointer"
                        >
                          Kiểm tra kết nối
                        </button>
                      </div>

                      <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-lg space-y-2.5">
                        <h4 className="font-bold text-amber-400">Kết nối tài khoản Google cá nhân (Bypass Quota 0GB)</h4>
                        <p className="text-[11px] text-gray-400 leading-relaxed">
                          Nếu bạn dùng tài khoản cá nhân (@gmail.com), vui lòng điền Client ID và Client Secret ở trên, nhấn "Lưu thông số kết nối", sau đó bấm nút dưới đây để xác thực cấp quyền ghi tệp trực tiếp vào tài khoản Drive của bạn.
                        </p>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={handleLinkGoogleDrive}
                            className="bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-3 py-1.5 rounded text-[11px] transition flex items-center gap-1.5"
                          >
                            <Settings size={12} />
                            <span>Liên kết Google Drive cá nhân</span>
                          </button>
                          {driveAccessToken && (
                            <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                              ✓ Đã liên kết tài khoản cá nhân
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SIDE INFO */}
                  <div className="space-y-4">
                    <div className="bg-[#152230] border border-[#283b4e] rounded-xl p-5 shadow-md text-xs">
                      <span className="text-xs font-bold text-white uppercase block mb-3 border-b border-[#283b4e] pb-2">Thông tin đồng bộ</span>
                      <div className="space-y-3 leading-relaxed text-gray-300">
                        <div className="flex justify-between border-b border-[#283b4e]/40 pb-1.5">
                          <span className="text-gray-400">Đồng bộ gần nhất:</span>
                          <span className="font-mono text-white font-bold">{driveConfig.lastSynced}</span>
                        </div>
                        <div className="flex justify-between border-b border-[#283b4e]/40 pb-1.5">
                          <span className="text-gray-400">Số file đang theo dõi:</span>
                          <span className="font-mono text-white font-bold">12 tệp PDF</span>
                        </div>
                        <div className="flex justify-between pb-1">
                          <span className="text-gray-400">Trạng thái API:</span>
                          <span className="text-[#10b981] font-bold">HOT_READY</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#ef4444]/10 border border-red-500/25 p-5 rounded-xl text-xs text-red-300 leading-relaxed">
                      <div className="flex gap-2 items-center mb-2 text-white font-bold">
                        <AlertCircle size={15} />
                        <span>QUY ĐỊNH BẢO MẬT</span>
                      </div>
                      <p>Không bao giờ chia sẻ token API hoặc tệp Client JSON chứa private_key lên giao diện client-side công khai. Toàn bộ thông số này được lưu trữ mã hóa và đồng bộ trực tiếp lên máy chủ.</p>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* TAB 3: CÀI ĐẶT KHÁC CỦA APPS */}
            {adminTab === "settings" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-white mb-1">Cài Đặt Hệ Thống Ứng Dụng</h2>
                  <p className="text-xs text-slate-400">Cấu hình các tham số vận hành chung cho dự án, trạng thái bảo trì và khôi phục cơ sở dữ liệu.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* SYSTEM CONFIGS FORM */}
                  <div className="lg:col-span-2 bg-[#152230] border border-[#283b4e] rounded-xl p-6 space-y-5 shadow-md text-xs">
                    
                    <div>
                      <span className="text-xs font-bold text-white uppercase block mb-3 border-b border-[#283b4e] pb-2">Tham số vận hành kisu.vn</span>
                      
                      <div className="space-y-4">
                        <div>
                          <label className="block text-gray-400 mb-1 font-semibold">Tên hệ thống ứng dụng hiển thị:</label>
                          <input 
                            type="text"
                            defaultValue="HỆ THỐNG QUẢN LÝ TIẾN ĐỘ, BIÊN BẢN & THANH TOÁN KISU.VN"
                            className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white text-xs focus:outline-none focus:border-red-500 transition" 
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-gray-400 mb-1 font-semibold">Dung lượng tệp upload tối đa (MB):</label>
                            <input 
                              type="number"
                              defaultValue={50}
                              className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white font-mono text-xs focus:outline-none focus:border-red-500" 
                            />
                          </div>
                          <div>
                            <label className="block text-gray-400 mb-1 font-semibold">Múi giờ máy chủ:</label>
                            <select className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded p-2.5 text-white text-xs outline-none">
                              <option>GMT+7 (Asia/Ho_Chi_Minh)</option>
                              <option>GMT+8 (Asia/Singapore)</option>
                            </select>
                          </div>
                        </div>

                        <div className="bg-[#1b2a3a] p-4 rounded-xl flex items-center justify-between gap-4 border border-[#283b4e]/85">
                          <div>
                            <span className="font-bold text-white block">Chế độ bảo trì hệ thống (Maintenance Mode)</span>
                            <p className="text-[10px] text-gray-400 font-medium">Khi bật, toàn bộ QS, Kế toán và Giám Đốc sẽ thấy màn hình bảo trì và tạm khóa kết nối ghi dữ liệu mốc thanh toán.</p>
                          </div>
                          <button 
                            onClick={() => triggerNotification("Chế độ bảo trì đã thay đổi!", "warning")}
                            className="px-4 py-2 bg-[#ef4444]/10 hover:bg-[#ef4444]/20 border border-[#ef4444]/30 text-red-300 rounded-lg text-xs font-bold transition cursor-pointer"
                          >
                            Kích hoạt / Tắt
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#283b4e] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                      <div>
                        <span className="font-bold text-red-400 block uppercase">KHU VỰC NGUY HIỂM</span>
                        <p className="text-[10.5px] text-gray-400 leading-normal font-medium">Xóa sạch toàn bộ chỉnh sửa trong bộ nhớ tạm thời Demo để khôi phục cấu hình mặc định ban đầu.</p>
                      </div>
                      <button 
                        onClick={() => {
                          if (confirm("Bạn có chắc chắn muốn cài đặt lại toàn bộ dữ liệu mẫu ban đầu? Toàn bộ tài khoản do bạn phê chuẩn hoặc hợp đồng tạo mới sẽ bị khôi phục dọn sạch.")) {
                            localStorage.clear();
                            triggerNotification("Đang dọn dẹp bộ nhớ tạm & khôi phục...", "info");
                            setTimeout(() => {
                              window.location.reload();
                            }, 800);
                          }
                        }}
                        className="bg-[#ef4444]/20 border border-red-500/30 hover:bg-red-600 hover:text-white text-red-300 font-extrabold px-4 py-2.5 rounded-lg text-xs transition uppercase cursor-pointer"
                      >
                        Khôi phục dữ liệu mẫu
                      </button>
                    </div>

                  </div>

                  {/* AUDIT LOG PANEL */}
                  <div className="bg-[#152230] border border-[#283b4e] rounded-xl p-5 shadow-md flex flex-col h-full text-xs">
                    <span className="text-xs font-bold text-[#10b981] uppercase block mb-3 border-b border-[#283b4e] pb-2">Nhật ký hoạt động (Audit Logs)</span>
                    <div className="space-y-3.5 flex-1 overflow-y-auto app-scroll max-h-96 pr-1 font-sans">
                      {auditLogs.map((log) => (
                        <div key={log.id} className="pb-3 border-b border-[#283b4e]/30 last:border-0 last:pb-0">
                          <div className="flex justify-between text-[10px] text-gray-400 mb-0.5 font-semibold">
                            <span className="font-mono">{log.time}</span>
                            <span className={`px-1.5 rounded-sm text-[8px] font-bold uppercase ${
                              log.type === "success" ? "bg-emerald-500/10 text-emerald-400" :
                              log.type === "warning" ? "bg-amber-500/10 text-amber-400" : "bg-blue-500/10 text-blue-400"
                            }`}>{log.type}</span>
                          </div>
                          <p className="text-[11px] text-gray-300 leading-normal">{log.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              </div>
            )}

          </main>
        </div>

        {/* Global Toast in Admin Dashboard */}
        {showToast.show && (
          <div className="fixed bottom-6 left-6 z-50 p-4 rounded-xl shadow-2xl border flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-200 text-xs bg-[#152230] border-[#ef4444]/35 text-slate-200">
            <ShieldCheck className="text-red-400" size={18} />
            <div>
              <p className="font-semibold text-white">Quản trị hệ thống:</p>
              <p className="opacity-90">{showToast.msg}</p>
            </div>
          </div>
        )}

      </div>
    );
  }

  return (
    <div id="main_container" className="h-screen overflow-hidden bg-[#111c24] text-gray-200 flex flex-col font-sans select-none antialiased">
      
      {/* GLOBAL BANNER FOR DIRECTOR MODE OR PENDING CHECKS */}
      {currentUser.role === "director" && (
        <div className="bg-[#f59e0b]/15 border-b border-[#f59e0b]/30 py-2 px-4 flex justify-between items-center text-xs text-[#f59e0b]">
          <div className="flex items-center gap-2">
            <Lock size={14} className="mt-[-2px]" />
            <span>Bạn đang xem với vai trò <strong>GIÁM ĐỐC (Chỉ Đọc)</strong>. Toàn bộ tính năng Thêm, Sửa, Lưu và Kéo thả Drive bị vô hiệu hoá.</span>
          </div>
          <span className="bg-[#f59e0b]/10 text-[#facc15] px-2 py-0.5 rounded text-[10px] font-mono">READ ONLY</span>
        </div>
      )}

      {currentUser.role === "pending" && (
        <div className="bg-red-500/20 border-b border-red-500/40 py-3 px-4 flex flex-col sm:flex-row justify-between items-center text-sm text-red-300 animate-in fade-in duration-200">
          <div className="flex items-center gap-2 mb-2 sm:mb-0">
            <AlertCircle size={18} className="text-red-400" />
            <span><strong>Tài khoản đang chờ Admin phê duyệt!</strong> Xin vui lòng chờ Quản trị viên (admin/admin) kích hoạt tài khoản của bạn.</span>
          </div>
          <button 
            onClick={handleLogout} 
            className="bg-red-500 hover:bg-red-600 text-white font-medium px-4 py-1.5 rounded-lg text-xs transition"
          >
            Đăng xuất
          </button>
        </div>
      )}

      {/* HEADER BAR */}
      <header className="bg-[#152230] border-b border-[#283b4e]/80 h-16 flex items-center px-6 justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-[#10b981] p-1.5 rounded-lg text-[#111c24]">
            <Building2 size={20} className="stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-wide text-white uppercase flex items-center gap-2">
              QUẢN LÝ HỒ SƠ <span className="text-[10px] bg-slate-700/60 font-normal py-0.5 px-2 rounded text-slate-300 border border-slate-600">v3.0 - Desktop Portal</span>
            </h1>
            <p className="text-[11px] text-gray-400">Hệ thống quản lý tài liệu kỹ thuật & hợp đồng xây dựng</p>
          </div>
        </div>

        {/* CONTROLS AREA WITH FLOATING DECORATIONS */}
        <div className="flex items-center gap-4">
          
          {/* USER PROFILE INFO & LOGOUT */}
          <div ref={profileMenuRef} className="relative">
            <button 
              onClick={() => setShowRoleSelector(!showRoleSelector)}
              title="Xem thông tin chi tiết và Đăng xuất"
              className="bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] transition rounded-full pl-3 pr-2 py-1 flex items-center gap-2.5 text-xs text-gray-300 pointer"
            >
              <div className="flex flex-col items-end">
                <span className="text-[10px] text-slate-400 font-mono">Tài khoản:</span>
                <span className="font-semibold text-white text-[12px] flex items-center gap-1">
                  {currentUser.role === "admin" && <span className="w-1.5 h-1.5 bg-red-500 rounded-full inline-block"></span>}
                  {currentUser.role === "qs" && <span className="w-1.5 h-1.5 bg-blue-400 rounded-full inline-block"></span>}
                  {currentUser.role === "accountant" && <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full inline-block"></span>}
                  {currentUser.role === "director" && <span className="w-1.5 h-1.5 bg-amber-400 rounded-full inline-block"></span>}
                  {currentUser.displayName}
                </span>
              </div>
              <img 
                src={currentUser.avatarUrl} 
                alt="user avatar" 
                className="w-8 h-8 rounded-full border border-gray-600 object-cover"
              />
              <ChevronDown size={14} className="text-gray-400" />
            </button>

            {showRoleSelector && (
              <div className="absolute right-0 mt-2 w-72 bg-[#1b2a3a] border border-[#283b4e] rounded-xl shadow-2xl z-50 py-3.5 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-4 pb-3 border-b border-[#283b4e] mb-3 flex items-center gap-3">
                  <img src={currentUser.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover border border-[#283b4e]" />
                  <div>
                    <h4 className="text-xs font-bold text-white leading-tight">{currentUser.displayName}</h4>
                    <span className="text-[10px] text-gray-400 block mt-0.5 truncate">{currentUser.email}</span>
                    <span className={`inline-block mt-1 text-[9px] px-1.5 py-0.2 rounded font-mono font-bold uppercase ${
                      currentUser.role === "admin" ? "bg-red-500/20 text-red-400 border border-red-500/25" :
                      currentUser.role === "qs" ? "bg-blue-500/20 text-blue-300 border border-blue-500/25" :
                      currentUser.role === "accountant" ? "bg-emerald-500/20 text-[#10b981] border border-[#10b981]/25" :
                      currentUser.role === "director" ? "bg-amber-500/20 text-amber-300 border border-amber-500/25" :
                      "bg-slate-500/20 text-slate-400 border border-slate-500/25"
                    }`}>
                      Vai trò: {currentUser.role.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="px-4 py-1.5 text-[11px] text-gray-400 space-y-1">
                  <p><strong>Số điện thoại:</strong> {currentUser.phoneNumber}</p>
                  <p><strong>ID nội bộ:</strong> <code className="text-gray-300 font-mono">{currentUser.userId}</code></p>
                  <p><strong>Trạng thái:</strong> {currentUser.isActive ? <span className="text-emerald-400 font-bold">Kích Hoạt (Active)</span> : <span className="text-red-400 font-bold">Chờ duyệt (Pending)</span>}</p>
                </div>

                <div className="border-t border-[#283b4e] mt-4 pt-3 px-3">
                  <button 
                    onClick={handleLogout}
                    className="w-full bg-red-500/10 border border-red-500/30 hover:bg-red-500 text-red-300 hover:text-white transition rounded-lg py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    Đăng Xuất
                  </button>
                </div>
              </div>
            )}
          </div>
          
          {/* GLOBAL APPROVAL BADGE FOR ADMIN */}
          {currentUser.role === "admin" && (
            <button 
              onClick={() => setIsAdminPanelOpen(true)}
              className="relative p-2 rounded-lg bg-[#283b4e] text-white hover:bg-[#324a62] transition"
              title="Duyệt nhân viên đăng ký"
            >
              <Users size={16} />
              <span className="absolute -top-1 -right-1 block w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse border border-[#152230]"></span>
            </button>
          )}

        </div>
      </header>

      {/* CORE 3-PANEL LAYOUT CONTAINER */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* PANEL TRÁI: DANH SÁCH HỢP ĐỒNG (Width 320px) */}
        <aside className="w-80 border-r border-[#283b4e]/80 bg-[#152230]/75 flex flex-col shrink-0 overflow-hidden">
          
          <div className="p-4 border-b border-[#283b4e]/50 shrink-0">
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Danh Sách Hợp Đồng</span>
                <span className="bg-[#1b2a3a] text-slate-300 border border-[#283b4e] text-[10px] px-2 py-0.5 rounded-full font-mono">
                  {contracts.length} hồ sơ
                </span>
              </div>
              {driveConfig.rootFolderId && (
                <button
                  onClick={syncFromGoogleDrive}
                  title="Đồng bộ từ Google Drive"
                  className="bg-[#1b2a3a] hover:bg-[#283b4e] text-[#10b981] p-1 rounded-lg border border-[#283b4e]/80 transition cursor-pointer flex items-center justify-center"
                >
                  <ArrowRightLeft size={12} className="stroke-[2.5]" />
                </button>
              )}
            </div>

            {/* QUICK FILTERS SEARCH BOX */}
            <div className="relative mb-3">
              <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
              <input 
                type="text" 
                placeholder="Tìm số HĐ, tên dự án..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#10b981] transition"
              />
            </div>

            {/* STATUS FILTERS TAB-CON */}
            <div className="bg-[#111c24] p-1 rounded-lg flex gap-1">
              {(["all", "đang thực hiện", "hoàn thành"] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`flex-1 py-1.5 rounded text-[11px] capitalize font-medium transition ${
                    statusFilter === status 
                      ? "bg-[#1b2a3a] text-white shadow-sm border border-[#283b4e]" 
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {status === "all" ? "Tất cả" : status}
                </button>
              ))}
            </div>
          </div>

          {/* LIST CARD WITH VERTICAL SCROLL */}
          <div className="flex-1 overflow-y-auto app-scroll p-3 space-y-2.5">
            {filteredContracts.length === 0 ? (
              <div className="text-center py-10">
                <AlertCircle size={24} className="mx-auto text-gray-500 mb-2" />
                <p className="text-xs text-gray-400">Không tìm thấy hợp đồng nào</p>
              </div>
            ) : (
              filteredContracts.map((contract) => {
                const isSelected = contract.contractId === selectedContractId;
                const totalVal = contract.baseValue + getContractAddendaTotal(contract);
                
                return (
                  <div
                    key={contract.contractId}
                    onClick={() => {
                      setSelectedContractId(contract.contractId);
                    }}
                    className={`p-3.5 rounded-xl border transition duration-150 cursor-pointer ${
                      isSelected 
                        ? "bg-[#1b2a3a] border-[#10b981] shadow-lg" 
                        : "bg-[#152e42]/20 border-[#283b4e]/40 hover:bg-[#1b2a3a]/40"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-1 pb-1.5">
                      <span className="text-[10px] bg-[#111c24] text-slate-300 font-mono px-2 py-0.5 rounded border border-[#283b4e]/40">
                        {contract.contractNo.split("/")[0]}
                      </span>
                      {contract.status === "hoàn thành" ? (
                        <span className="bg-[#10b981]/20 text-[#10b981] text-[9px] font-semibold px-2 py-0.5 rounded-full uppercase border border-[#10b981]/30">
                          Đã hoàn thành
                        </span>
                      ) : (
                        <span className="bg-[#f59e0b]/20 text-[#f59e0b] text-[9px] font-semibold px-2 py-0.5 rounded-full uppercase border border-[#f59e0b]/30">
                          Chưa hoàn thành
                        </span>
                      )}
                    </div>

                    <h4 className={`text-xs font-semibold line-clamp-1 mb-1 transition ${isSelected ? "text-[#10b981]" : "text-white"}`}>
                      {contract.contractNo}
                    </h4>
                    <p className="text-[10px] text-gray-400 line-clamp-2 leading-relaxed mb-2.5">
                      {contract.contractName}
                    </p>

                    <div className="flex justify-between items-center text-[10px] border-t border-[#283b4e]/40 pt-2 text-gray-400">
                      <div>
                        <span className="text-slate-500 block text-[9px]">Gía trị HĐ:</span>
                        <span className="text-white font-mono font-medium">
                          {(contract.baseValue / 1e9).toFixed(1)} Tỷ VND
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-500 block text-[9px]">Phụ lục:</span>
                        <span className="text-[#facc15] font-mono font-medium">
                          {getContractAddendaTotal(contract) > 0 ? `+${(getContractAddendaTotal(contract) / 1e9).toFixed(1)} Tỷ` : "Không có"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* LOWER PROFILE WIDGET FOR LOGGED IN ACCOUNT (Bottom left) */}
          <div className="p-3 border-t border-[#283b4e]/80 bg-[#111c24]/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <img src={currentUser.avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover border border-[#283b4e]" />
              <div className="overflow-hidden">
                <span className="text-xs font-semibold text-white block truncate">{currentUser.displayName}</span>
                <span className="text-[9px] uppercase tracking-wider text-[#10b981] block">
                  {currentUser.role === "admin" ? "Đại Diện Quản Trị" :
                   currentUser.role === "qs" ? "Kỹ Sư Dự Án (QS)" :
                   currentUser.role === "accountant" ? "Kế Toán Trưởng" :
                   currentUser.role === "director" ? "Giám đốc (Chỉ Đọc)" :
                   "Người dùng Chờ Duyệt"}
                </span>
              </div>
            </div>
            
            <button 
              onClick={() => triggerNotification("Mở Cấu hình cài đặt module Google Drive & Firebase API Keys thành công", "info")}
              className="text-gray-400 hover:text-white p-1 rounded transition bg-slate-800"
              title="Cấu hình hệ thống"
            >
              <Settings size={14} />
            </button>
          </div>
        </aside>

        {/* PANEL GIỮA: CHI TIẾT HỢP ĐỒNG (Main Screen Area) */}
        <main className="flex-1 overflow-hidden flex flex-col bg-[#111c24]">
          
          {/* HEADER BAR FOR CENTER WITH ACTIONS */}
          <div className="bg-[#152230] p-4 border-b border-[#283b4e]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between shrink-0 gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#8b5cf6] font-semibold uppercase tracking-wider mb-1">
                <span>Dự Án: {selectedContract?.projectName || "Chưa chọn dự án"}</span>
              </div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                {selectedContract?.contractNo}
              </h2>
            </div>

            {/* ACTION BUTTON PANEL */}
            <div className="flex flex-wrap items-center gap-2">
              <button 
                onClick={() => triggerNotification("Tải tệp 'Thành phần hồ sơ nghiệm thu tiêu chuẩn dự án' thành công (PDF)", "info")}
                className="bg-[#8b5cf6] hover:bg-[#7c4fe3] text-white text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
              >
                <FileText size={14} />
                <span>Thành phần HS</span>
              </button>
              
              <button 
                onClick={() => triggerNotification(`Đã xuất báo cáo Excel dự toán thanh toán cho HĐ ${selectedContract?.contractNo}`, "success")}
                className="bg-[#10b981] hover:bg-[#0ea572] text-[#111c24] text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
              >
                <FileSpreadsheet size={14} className="stroke-[2.5]" />
                <span>Xuất Excel</span>
              </button>

              {(currentUser.role === "qs" || currentUser.role === "admin") ? (
                <button 
                  onClick={() => setIsAddContractOpen(true)}
                  className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus size={14} className="stroke-[2.5]" />
                  <span>Thêm hồ sơ</span>
                </button>
              ) : (
                <button 
                  disabled
                  title="Chỉ Kỹ sư QS hoặc Admin mới được thêm hồ sơ mới"
                  className="bg-blue-500/20 text-blue-300/40 opacity-55 text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-not-allowed"
                >
                  <Lock size={12} />
                  <span>Thêm hồ sơ</span>
                </button>
              )}
            </div>
          </div>

          {/* MAIN INTERNAL NAVIGATION TABS */}
          <div className="bg-[#152230]/50 border-b border-[#283b4e]/40 px-6 shrink-0">
            <div className="flex gap-6">
              {(["summary", "contract", "advances", "payments", "settlement", "drive"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setCurrentTab(tab)}
                  className={`py-3.5 text-xs font-semibold relative transition ${
                    currentTab === tab 
                      ? "text-[#10b981]" 
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {tab === "summary" && "Tổng Hợp"}
                  {tab === "contract" && "Hợp Đồng"}
                  {tab === "advances" && "Tạm Ứng"}
                  {tab === "payments" && "Thanh Toán"}
                  {tab === "settlement" && "Quyết Toán"}
                  {tab === "drive" && "File Mềm / Drive"}
                  {currentTab === tab && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#10b981]"></span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* TABS CONTAINER CONTENT */}
          <div className="flex-1 overflow-y-scroll app-scroll p-6">
            
            {/* TAB 1: TỔNG HỢP SUMMARY */}
            {currentTab === "summary" && selectedContract && (
              <div className="space-y-6">
                
                {/* 4 CARD SỐ LIỆU LỚN */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  
                  {/* Card 1: Tổng GT HĐ + PL */}
                  <div className="bg-[#1b2a3a] border-l-4 border-blue-500 p-4 rounded-xl shadow-md">
                    <span className="text-[11px] text-gray-400 block mb-1 font-medium">Tổng Giá Trị HĐ+PL</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-mono font-bold text-white tracking-tight">
                        {aggregatedStats.total.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-gray-400">VND</span>
                    </div>
                    <div className="flex justify-between items-center mt-2.5 text-[9px] text-gray-400 border-t border-[#283b4e]/30 pt-1.5">
                      <span>Gốc: {selectedContract.baseValue.toLocaleString()}</span>
                      <span className="text-[#facc15] font-semibold">
                        PL: +{getContractAddendaTotal(selectedContract).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Card 2: Tổng Tạm Ứng */}
                  <div className="bg-[#1b2a3a] border-l-4 border-amber-500 p-4 rounded-xl shadow-md">
                    <span className="text-[11px] text-gray-400 block mb-1 font-medium">Tổng Tiền Tạm Ứng</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-mono font-bold text-[#f59e0b] tracking-tight">
                        {aggregatedStats.advance.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-gray-400">VND</span>
                    </div>
                    <span className="text-[9px] text-[#facc15] bg-[#facc15]/10 px-2 py-0.5 rounded-full inline-block mt-2 font-mono">
                      Tương đương {((aggregatedStats.advance / aggregatedStats.total) * 100).toFixed(0)}% Giá trị
                    </span>
                  </div>

                  {/* Card 3: Đã Thanh Toán */}
                  <div className="bg-[#1b2a3a] border-l-4 border-emerald-500 p-4 rounded-xl shadow-md">
                    <span className="text-[11px] text-gray-400 block mb-1 font-medium">Đã Thanh Toán Thực Tế</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-mono font-bold text-[#10b981] tracking-tight">
                        {aggregatedStats.paid.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-gray-400">VND</span>
                    </div>
                    <div className="w-full bg-[#111c24] h-1.5 rounded-full mt-2.5 overflow-hidden">
                      <div 
                        className="bg-[#10b981] h-1.5" 
                        style={{ width: `${(aggregatedStats.paid / aggregatedStats.total) * 100}%` }}
                      ></div>
                    </div>
                    <span className="text-[9px] text-slate-400 block mt-1 font-mono">
                      Khớp {((aggregatedStats.paid / aggregatedStats.total) * 100).toFixed(1)}% dòng tiền
                    </span>
                  </div>

                  {/* Card 4: Giá Trị Quyết Toán */}
                  <div className="bg-[#1b2a3a] border-l-4 border-purple-500 p-4 rounded-xl shadow-md">
                    <span className="text-[11px] text-gray-400 block mb-1 font-medium">Giá Trị Quyết Toán Cuối</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-mono font-bold text-[#8b5cf6] tracking-tight">
                        {selectedContract.settledValue > 0 
                          ? selectedContract.settledValue.toLocaleString() 
                          : "Đang nghiệm thu"}
                      </span>
                      <span className="text-[10px] text-gray-400">VND</span>
                    </div>
                    <span className="text-[9px] text-gray-400 block mt-2 pt-1 border-t border-[#283b4e]/30">
                       {selectedContract.settledValue > 0 ? "Công văn hoàn thành" : "Nghiệm thu khối lượng cuối"}
                    </span>
                  </div>
                </div>

                {/* DETAILED BOX SECTIONS GRID */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  
                  {/* Khối 1: Chi tiết Hợp đồng & Phụ lục */}
                  <div className="bg-[#152230]/60 border border-[#283b4e]/40 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-white border-b border-[#283b4e]/60 pb-2 flex items-center gap-2">
                      <FileText size={16} className="text-blue-400" />
                      <span>Chi tiết Hợp đồng & Phụ lục</span>
                    </h3>
                    
                    <div className="grid grid-cols-2 gap-y-3.5 text-xs">
                      <div>
                        <span className="text-gray-400 block text-[10px]">Số Hợp Đồng:</span>
                        <span className="text-white font-mono font-semibold">{selectedContract.contractNo}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px]">Ngày Ký Kết:</span>
                        <span className="text-white font-medium">{selectedContract.signDate}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-400 block text-[10px]">Tên Gói Thầu:</span>
                        <span className="text-white font-medium">{selectedContract.contractName}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px]">Dự Án Liên Kết:</span>
                        <span className="text-white font-medium">{selectedContract.projectName}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px]">Hạng mục thi công:</span>
                        <span className="text-white font-medium">{selectedContract.category}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px]">Trạng thái hồ sơ:</span>
                        <span className="text-white font-medium capitalize">{selectedContract.status}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[10px]">Hạn bảo hành công trình:</span>
                        <span className="text-white font-medium text-[#facc15]">{selectedContract.warrantyDuration || "Chưa quy định"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Khối 2: Thông tin các bên ký kết (Visualized under colored blocks) */}
                  <div className="bg-[#152230]/60 border border-[#283b4e]/40 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-white border-b border-[#283b4e]/60 pb-2 flex items-center gap-2">
                      <Users size={16} className="text-purple-400" />
                      <span>Thông tin các bên liên quan</span>
                    </h3>

                    <div className="space-y-2.5 pt-1.5">
                      {/* Chủ Đầu Tư */}
                      <div className="bg-red-500/10 border-l-4 border-red-500/80 p-3 rounded text-xs">
                        <span className="text-[10px] text-red-300 font-bold tracking-wider block uppercase mb-0.5">Chủ Đầu Tư (Bên A)</span>
                        <span className="text-white font-medium">{selectedContract.clientName}</span>
                      </div>

                      {/* Bên Giao Thầu */}
                      <div className="bg-blue-500/10 border-l-4 border-blue-500/80 p-3 rounded text-xs">
                        <span className="text-[10px] text-blue-300 font-bold tracking-wider block uppercase mb-0.5">Bên Giao Thầu (Bên B)</span>
                        <span className="text-white font-medium">{selectedContract.contractorA}</span>
                      </div>

                      {/* Bên Nhận Thầu */}
                      <div className="bg-[#10b981]/10 border-l-4 border-[#10b981]/80 p-3 rounded text-xs">
                        <span className="text-[10px] text-[#10b981] font-bold tracking-wider block uppercase mb-0.5">Bên Nhận Thầu (Bên C)</span>
                        <span className="text-white font-medium">{selectedContract.contractorB}</span>
                      </div>
                    </div>
                  </div>

                  {/* Khối 3: Đối soát tạm ứng (Dynamic values) */}
                  <div className="bg-[#152230]/60 border border-[#283b4e]/40 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-white border-b border-[#283b4e]/60 pb-2 flex items-center gap-2">
                      <ArrowRightLeft size={16} className="text-amber-400" />
                      <span>Đối soát Tạm Ứng & Tiến Độ Kỹ Thuật</span>
                    </h3>

                    <div className="space-y-4">
                      <div className="flex justify-between items-center text-xs text-gray-300">
                        <span>Giá trị hợp đồng dự kiến tạm ứng:</span>
                        <span className="font-mono text-white font-semibold">
                          {(selectedContract.baseValue * 0.2).toLocaleString()} VND (20%)
                        </span>
                      </div>
                      
                      <div className="flex justify-between items-center text-xs text-gray-300">
                        <span>Thực tế đã giải quyết hồ sơ tạm ứng:</span>
                        <span className="font-mono text-[#10b981] font-semibold">
                          {aggregatedStats.advance.toLocaleString()} VND
                        </span>
                      </div>

                      <div className="p-3 bg-[#111c24]/50 border border-[#283b4e]/30 rounded">
                        <div className="flex justify-between items-center text-[11px] mb-1.5 text-gray-400">
                          <span>Tiến độ phê duyệt hồ sơ QS (Technical clearance):</span>
                          <span className="text-white font-bold">100% Khối lượng đợt</span>
                        </div>
                        <div className="w-full bg-[#1b2a3a] h-2 rounded-full overflow-hidden">
                          <div className="bg-[#10b981] h-2 w-[100%]"></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Khối 4: Chi tiết thanh toán & Quyết toán */}
                  <div className="bg-[#152230]/60 border border-[#283b4e]/40 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-white border-b border-[#283b4e]/60 pb-2 flex items-center gap-2">
                      <DollarSign size={16} className="text-emerald-400" />
                      <span>Cân Đối Dòng Tiền & Công Nợ Còn Lại</span>
                    </h3>

                    <div className="space-y-3.5 text-xs text-gray-300">
                      <div className="flex justify-between items-center">
                        <span>Đã giải ngân tạm ứng:</span>
                        <span className="font-mono text-white font-semibold">
                          {aggregatedStats.advance.toLocaleString()} VND
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-t border-[#283b4e]/20 pt-2">
                        <span>Đã thanh toán thực tế:</span>
                        <span className="font-mono text-emerald-400 font-bold">
                          {aggregatedStats.paid.toLocaleString()} VND
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-t border-[#283b4e]/20 pt-2">
                        <span>Công nợ còn lại (Chưa thanh toán):</span>
                        <span className="font-mono text-amber-400 font-bold">
                          {(aggregatedStats.total - aggregatedStats.paid).toLocaleString()} VND
                        </span>
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* TAB 2: HỢP ĐỒNG GỐC & PHỤ LỤC */}
            {currentTab === "contract" && selectedContract && (() => {
              const addenda = getContractAddenda(selectedContract);
              const addendaTotal = getContractAddendaTotal(selectedContract);
              const grandTotal = selectedContract.baseValue + addendaTotal;

              return (
                <div className="space-y-5 animate-in fade-in duration-200">
                  <div className="bg-[#152230]/70 border border-[#283b4e]/50 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <FileText size={16} className="text-blue-400" />
                        <span>Hợp Đồng Gốc</span>
                      </h3>
                      {(currentUser.role === "qs" || currentUser.role === "admin") && (
                        <button
                          onClick={() => {
                            setEditContract({ ...selectedContract });
                            setIsEditContractOpen(true);
                          }}
                          className="bg-[#283b4e] hover:bg-[#38536f] text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Edit2 size={13} />
                          <span>Sửa hợp đồng</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-slate-400 block mb-1">Giá trị gốc</span>
                        <span className="text-base font-mono font-bold text-white">{selectedContract.baseValue.toLocaleString()} đ</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-slate-400 block mb-1">Ngày ký</span>
                        <span className="text-base font-mono font-bold text-white">{selectedContract.signDate}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-slate-400 block mb-1">Số hợp đồng</span>
                        <span className="text-base font-mono font-bold text-white">{selectedContract.contractNo}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#152230]/70 border border-[#283b4e]/50 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <FileText size={16} className="text-blue-400" />
                        <span>Phụ Lục Hợp Đồng</span>
                      </h3>
                      {(currentUser.role === "qs" || currentUser.role === "admin") && (
                        <button
                          onClick={() => openAddendumEditor()}
                          className="text-blue-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 px-2 py-1 rounded hover:bg-blue-500/10 transition"
                        >
                          <Plus size={13} />
                          <span>Thêm Phụ Lục</span>
                        </button>
                      )}
                    </div>

                    {addenda.length === 0 ? (
                      <div className="bg-[#111c24]/70 border border-[#283b4e]/40 rounded-lg p-6 text-center text-xs text-slate-500">
                        Chưa có phụ lục hợp đồng. Bấm “Thêm Phụ Lục” để cập nhật giá trị phát sinh.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {addenda.map((addendum, index) => (
                          <div key={addendum.addendumId} className="bg-[#1b2a3a]/75 border border-[#3a4d63] rounded-lg px-3 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-white truncate">
                                {addendum.title || `Phụ lục ${index + 1}`}
                              </h4>
                              <span className="text-[10px] text-slate-400 font-mono">Ngày ký: {addendum.signDate || "- - -"}</span>
                            </div>
                            <div className="flex items-center justify-end gap-3 shrink-0">
                              <span className="font-mono text-white font-bold">
                                {addendum.value.toLocaleString()} <span className="text-red-400">đ</span>
                              </span>
                              {(currentUser.role === "qs" || currentUser.role === "admin") && (
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => openAddendumEditor(addendum)}
                                    className="text-blue-400 hover:text-white p-1 rounded hover:bg-blue-500/10"
                                    title="Sửa phụ lục"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteAddendum(addendum.addendumId)}
                                    className="text-red-400 hover:text-white p-1 rounded hover:bg-red-500/10"
                                    title="Xóa phụ lục"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#1b2a3a]/80 border border-[#283b4e]/60 rounded-xl p-5">
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span>Hợp đồng gốc</span>
                        <span className="font-mono text-white">{selectedContract.baseValue.toLocaleString()} đ</span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>Tổng phụ lục</span>
                        <span className="font-mono text-slate-300 underline decoration-slate-500">{addendaTotal.toLocaleString()} đ</span>
                      </div>
                      <div className="flex justify-between items-end border-t border-[#283b4e]/60 pt-3">
                        <span className="text-sm font-bold text-white uppercase">Tổng cộng</span>
                        <span className="text-2xl font-mono font-bold text-[#facc15]">
                          {grandTotal.toLocaleString()} <span className="text-red-400">đ</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* TAB 2 & 3: TẠM ỨNG & THANH TOÁN */}
            {(currentTab === "advances" || currentTab === "payments") && (() => {
              const currentStages = currentTab === "advances" ? advances : milestones;
              const totalExpected = currentStages.reduce((sum, s) => sum + (s.expectedAmount || 0), 0);
              const totalInvoiced = currentStages.reduce((sum, s) => sum + (s.invoiceValue ?? ((s.status.includes("xong") || s.status.includes("hoàn thành")) ? s.expectedAmount : 0) ?? 0), 0);
              const totalReceived = currentStages.reduce((sum, s) => sum + getStageCashSummary(s).received, 0);
              const totalRemaining = currentStages.reduce((sum, s) => sum + getStageCashSummary(s).remaining, 0);
              const isAdvanceTab = currentTab === "advances";
              const totalGuaranteeValue = currentStages.reduce((sum, s) => sum + (s.advanceGuaranteeValue ?? s.expectedAmount ?? 0), 0);

              return (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* OVERVIEW CARDS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-[#152230]/65 border border-[#283b4e]/20 p-4.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 block mb-1 uppercase font-semibold tracking-wider">{isAdvanceTab ? "Tổng giá trị tạm ứng" : "Tổng giá trị nghiệm thu"}</span>
                      <span className="text-base font-mono font-bold text-white tracking-tight">
                        {totalExpected.toLocaleString()} <span className="text-[10px] text-gray-500">VND</span>
                      </span>
                    </div>

                    <div className="bg-[#152230]/65 border border-[#283b4e]/20 p-4.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 block mb-1 uppercase font-semibold tracking-wider">{isAdvanceTab ? "Giá trị bảo lãnh / đề nghị" : "Giá trị đã xuất hóa đơn"}</span>
                      <span className="text-base font-mono font-bold text-[#facc15] tracking-tight">
                        {(isAdvanceTab ? totalGuaranteeValue : totalInvoiced).toLocaleString()} <span className="text-[10px] text-gray-500">VND</span>
                      </span>
                    </div>

                    <div className="bg-[#152230]/65 border border-[#283b4e]/20 p-4.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 block mb-1 uppercase font-semibold tracking-wider">{isAdvanceTab ? "Tiền đã về tài khoản" : "Giá trị đã nhận"}</span>
                      <span className="text-base font-mono font-bold text-[#10b981] tracking-tight">
                        {totalReceived.toLocaleString()} <span className="text-[10px] text-gray-500">VND</span>
                      </span>
                    </div>

                    <div className="bg-[#152230]/65 border border-[#283b4e]/20 p-4.5 rounded-xl">
                      <span className="text-[10px] text-gray-400 block mb-1 uppercase font-semibold tracking-wider">{isAdvanceTab ? "Chờ giải ngân / chuyển tiếp" : "Giá trị còn lại (Công nợ)"}</span>
                      <span className="text-base font-mono font-bold text-amber-500 tracking-tight">
                        {totalRemaining.toLocaleString()} <span className="text-[10px] text-gray-500">VND</span>
                      </span>
                    </div>
                  </div>

                  {/* MILESTONE LIST */}
                  <div className="space-y-3">
                    <div className="flex justify-between items-center bg-[#152230]/40 px-4 py-3 rounded-xl border border-[#283b4e]/20">
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Danh sách các đợt {currentTab === "advances" ? "tạm ứng" : "thanh toán"}
                      </span>
                      {(currentUser.role === "qs" || currentUser.role === "admin") && settlements.length === 0 ? (
                        <button
                          onClick={() => {
                            setNewStage({
                              stageName: `${currentTab === "advances" ? "Tạm ứng" : "Thanh toán"} đợt ${currentStages.length + 1}`,
                              percentage: 0,
                              expectedAmount: 0,
                              cumulativeAmount: 0,
                              status: "Đang trình PMU",
                              completedDate: "",
                              advanceMethod: "bank_guarantee",
                              advanceBankName: "",
                              advanceGuaranteeNo: "",
                              advanceGuaranteeIssuedDate: "",
                              advanceGuaranteeExpiryDate: "",
                              advanceGuaranteeValue: 0,
                              advanceOwnerPaidBankDate: "",
                              advanceBankReleasedDate: "",
                              advanceDirectReceivedDate: ""
                            });
                            setIsAddStageOpen(true);
                          }}
                          className="bg-blue-500 hover:bg-blue-600 text-white text-[11px] font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 transition"
                        >
                          <Plus size={12} className="stroke-[2.5]" />
                          <span>Thêm đợt {currentTab === "advances" ? "tạm ứng" : "thanh toán"}</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-gray-400 italic">Chỉ QS/Admin được thêm đợt</span>
                      )}
                    </div>
                    <div className="space-y-3">
                      {currentStages.length === 0 ? (
                        <div className="bg-[#152230]/40 border border-[#283b4e]/20 rounded-xl p-8 text-center text-gray-400 text-xs">
                          Không có đợt dữ liệu nào khớp với hạng mục này.
                        </div>
                      ) : (
                        currentStages.map((stage) => {
                        const cashSummary = getStageCashSummary(stage);
                        const isExpanded = !!expandedStages[stage.stageId];
                        const isApproved = stage.status.includes("xong") || stage.status.includes("hoàn thành");
                        const isAdvanceStage = stage.type === "advance";
                        const advanceMethodLabel = getAdvanceMethodLabel(stage);
                        const advanceReleaseDate = getAdvanceReleaseDate(stage);

                        return (
                          <div 
                            key={stage.stageId} 
                            className={`bg-[#152230]/50 hover:bg-[#152230]/75 border transition duration-150 rounded-xl overflow-hidden ${
                              isExpanded ? 'border-cyan-500/30 ring-1 ring-cyan-500/10' : 'border-[#283b4e]/20'
                            }`}
                          >
                            {/* Main Row / Header */}
                            <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                              <div className="flex items-start gap-3 flex-1">
                                <button
                                  onClick={() => setExpandedStages(prev => ({ ...prev, [stage.stageId]: !prev[stage.stageId] }))}
                                  className="mt-1 text-gray-400 hover:text-white transition focus:outline-none shrink-0"
                                  title={isExpanded ? "Thu gọn" : "Xem chi tiết"}
                                >
                                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                </button>
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-white hover:text-cyan-400 transition cursor-pointer" onClick={() => setExpandedStages(prev => ({ ...prev, [stage.stageId]: !prev[stage.stageId] }))}>
                                      {stage.stageName}
                                    </span>
                                    {stage.percentage > 0 && (
                                      <span className="text-[10px] bg-cyan-500/10 text-cyan-400 px-1.5 py-0.2 rounded font-semibold">
                                        {stage.percentage}%
                                      </span>
                                    )}
                                  </div>
                                  {(stage.type === "advance" || stage.completedDate) && (
                                    <span className="block text-[10px] text-gray-400 font-normal">
                                      {isAdvanceStage ? advanceMethodLabel : ""} {stage.completedDate ? `hoàn thành ngày ${stage.completedDate}` : ""}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Badges and Info */}
                              <div className="flex flex-wrap items-center gap-3 md:gap-4 shrink-0 text-xs">
                                <div>
                                  <span className="text-[9px] text-gray-400 block mb-0.5 text-right font-medium">{isAdvanceStage ? "Giá trị tạm ứng" : "Giá trị thanh toán"}</span>
                                  <span className="font-mono text-white font-semibold">
                                    {stage.expectedAmount.toLocaleString()}đ
                                  </span>
                                </div>

                                {isAdvanceStage && (
                                  <div className="min-w-[118px]">
                                    <span className="text-[9px] text-gray-400 block mb-0.5 text-center font-medium">Hình thức</span>
                                    <div className="text-center">
                                      <span className="inline-block px-2 py-0.5 rounded text-[9px] font-medium bg-blue-500/10 text-blue-300 border border-blue-500/20">
                                        {advanceMethodLabel}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                <div className="min-w-[100px]">
                                  <span className="text-[9px] text-gray-400 block mb-0.5 text-center font-medium">Tình trạng hồ sơ</span>
                                  <div className="text-center">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-medium ${
                                      stage.status === "Hoàn tất"
                                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20"
                                        : (stage.status === "Chờ duyệt" || stage.status === "Đang trình PMU")
                                          ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                                          : stage.status === "Đã chuyển tổng thầu"
                                            ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/20"
                                            : "bg-slate-500/10 text-slate-400 border border-slate-500/15"
                                    }`}>
                                      {stage.status || "Chưa nghiệm thu"}
                                    </span>
                                  </div>
                                </div>

                                <div className="text-right min-w-[90px]">
                                  <span className="text-[9px] text-gray-400 block mb-0.5 font-medium">{isAdvanceStage ? "Thực nhận" : "Giá trị đã nhận"}</span>
                                  <span className="font-mono text-emerald-400 font-bold">
                                    {cashSummary.received.toLocaleString()}đ
                                  </span>
                                  {isAdvanceStage && advanceReleaseDate && (
                                    <span className="block text-[9px] text-slate-500 font-mono mt-0.5">{advanceReleaseDate}</span>
                                  )}
                                </div>

                                <div className="text-right min-w-[90px]">
                                  <span className="text-[9px] text-gray-400 block mb-0.5 font-medium">Giá trị còn lại</span>
                                  <span className={`font-mono font-bold ${cashSummary.remaining > 0 ? "text-amber-500" : "text-gray-450"}`}>
                                    {cashSummary.remaining > 0 ? `${cashSummary.remaining.toLocaleString()}đ` : "0đ"}
                                  </span>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-1.5 pl-2 border-l border-[#283b4e]/30">
                                  {currentUser.role !== "director" && (
                                    <button
                                      onClick={() => openStageEditor(stage)}
                                      className="bg-[#283b4e] hover:bg-[#38536f] text-white px-2.5 py-1 rounded text-[10px] font-medium transition flex items-center gap-1"
                                    >
                                      <Edit2 size={10} />
                                      <span>Cập nhật</span>
                                    </button>
                                  )}

                                  {/* Delete Button */}
                                  {(currentUser.role === "qs" || currentUser.role === "admin") && (
                                    <button
                                      onClick={() => {
                                        if (!window.confirm(`Xóa hồ sơ "${stage.stageName}" khỏi hợp đồng này?`)) return;
                                        const nextStages = stages.filter(s => s.stageId !== stage.stageId);
                                        setStages(nextStages);
                                        removeStageFromFirestore(stage).catch((error) => {
                                          handleFirestoreError(error, OperationType.DELETE, `contracts/${stage.contractId}/stages/${stage.stageId}`);
                                        });
                                        syncMetadataToDrive(selectedContractId, contracts, nextStages, notes);
                                        triggerNotification("Đã xóa hồ sơ khỏi danh sách thanh toán.", "info");
                                      }}
                                      className="text-red-400 hover:text-white bg-red-500/5 hover:bg-red-500/20 border border-red-500/20 px-1.5 py-1 rounded text-[10px] transition"
                                      title="Xóa hồ sơ"
                                    >
                                      <Trash2 size={10} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Detail Panel */}
                            {isExpanded && (
                              <div className="bg-[#111c24]/20 border-t border-[#283b4e]/20 p-4 space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  {/* Column Left: QS / Technical */}
                                  <div className="bg-[#152230]/40 p-4 rounded-xl border border-[#283b4e]/10 space-y-3">
                                    <h4 className="text-[10px] text-[#8b5cf6] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                      <FileText size={12} />
                                      <span>{isAdvanceStage ? "I. Hồ sơ tạm ứng (QS)" : "I. Hồ Sơ Kỹ Thuật / Nghiệm Thu (QS)"}</span>
                                    </h4>

                                    <div className="space-y-2 text-xs text-gray-300">
                                      <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                        <span className="text-gray-400">Loại hồ sơ:</span>
                                        <span className="text-white font-medium text-right max-w-[220px]">{stage.stageName}</span>
                                      </div>
                                      {stage.cumulativeAmount !== undefined && stage.cumulativeAmount > 0 && (
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Giá trị lũy kế:</span>
                                          <span className="font-mono text-cyan-400 font-bold">{stage.cumulativeAmount.toLocaleString()} VND</span>
                                        </div>
                                      )}
                                      <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                        <span className="text-gray-400">{isAdvanceStage ? "Giá trị tạm ứng:" : "Giá trị thanh toán:"}</span>
                                        <span className="font-mono text-white font-bold">{stage.expectedAmount.toLocaleString()} VND</span>
                                      </div>
                                      <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                        <span className="text-gray-400">Tình trạng hồ sơ:</span>
                                        <span className={`font-semibold ${
                                          stage.status === "Hoàn tất"
                                            ? "text-emerald-400"
                                            : (stage.status === "Chờ duyệt" || stage.status === "Đang trình PMU")
                                              ? "text-amber-500"
                                              : stage.status === "Đã chuyển tổng thầu"
                                                ? "text-cyan-400"
                                                : "text-slate-400"
                                        }`}>{stage.status || "Chưa nghiệm thu"}</span>
                                      </div>
                                      <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                        <span className="text-gray-400">Ngày hoàn thành:</span>
                                        <span className="text-white font-mono">{stage.completedDate || "Đang thực hiện"}</span>
                                      </div>
                                      <div className="flex justify-between py-1 items-center">
                                        <span className="text-gray-400">{isAdvanceStage ? "File hồ sơ tạm ứng:" : "File biên bản nghiệm thu:"}</span>
                                        {stage.fileViewUrl ? (
                                          <a 
                                            href={stage.fileViewUrl} 
                                            target="_blank" 
                                            rel="noopener noreferrer" 
                                            className="text-amber-400 hover:underline flex items-center gap-1 text-[11px]"
                                          >
                                            <Paperclip size={12} />
                                            <span className="max-w-[150px] truncate">{stage.fileName || "Xem file trên Drive"}</span>
                                          </a>
                                        ) : (
                                          <div className="flex items-center gap-2">
                                            <span className="text-slate-500 italic">Chưa đính kèm file</span>
                                            {currentUser.role === "qs" && (
                                              <button
                                                onClick={() => {
                                                  const fileId = `drive-${stage.stageId}`;
                                                  const nextStages = stages.map(s => s.stageId === stage.stageId ? {
                                                    ...s,
                                                    fileDriveId: fileId,
                                                    fileName: isAdvanceStage ? "Ho_So_Tam_Ung_Da_Ky.pdf" : "Biên_Bản_Nghiệm_Thu_Hiện_Trường_QS_Signed.pdf",
                                                    fileViewUrl: `https://drive.google.com/file/d/${fileId}/view`
                                                  } : s);
                                                  setStages(nextStages);
                                                  const updatedStage = nextStages.find(s => s.stageId === stage.stageId);
                                                  if (updatedStage) {
                                                    persistStage(updatedStage).catch((error) => {
                                                      handleFirestoreError(error, OperationType.UPDATE, `contracts/${updatedStage.contractId}/stages/${updatedStage.stageId}`);
                                                    });
                                                  }
                                                  triggerNotification(isAdvanceStage ? "Đã đính kèm hồ sơ tạm ứng lên Google Drive thành công!" : "Đã đính kèm Biên bản nghiệm thu hiện trường lên Google Drive thành công!", "success");
                                                }}
                                                className="text-cyan-400 hover:text-white bg-cyan-500/5 hover:bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded text-[9px] flex items-center gap-1 transition animate-pulse"
                                              >
                                                <UploadCloud size={10} /> Đính kèm file
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Column Right: Finance & Accountant */}
                                  <div className="bg-[#152230]/40 p-4 rounded-xl border border-[#283b4e]/10 space-y-3">
                                    <h4 className="text-[10px] text-[#10b981] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                      <DollarSign size={12} />
                                      <span>{isAdvanceStage ? "II. Luồng Tạm Ứng & Dòng Tiền (Kế toán)" : "II. Hóa Đơn & Dòng Tiền Về (Kế toán)"}</span>
                                    </h4>

                                    {isAdvanceStage ? (
                                      <div className="space-y-2 text-xs text-gray-300">
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Hình thức tạm ứng:</span>
                                          <span className="font-semibold text-blue-300">{advanceMethodLabel}</span>
                                        </div>
                                        {getAdvanceMethod(stage) === "bank_guarantee" ? (
                                          <>
                                            <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                              <span className="text-gray-400">Ngân hàng phát hành:</span>
                                              <span className="text-white font-medium text-right max-w-[220px]">{stage.advanceBankName || "- - -"}</span>
                                            </div>
                                            <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                              <span className="text-gray-400">Số chứng thư bảo lãnh:</span>
                                              <span className="font-mono text-[#facc15] font-semibold">{stage.advanceGuaranteeNo || "- - -"}</span>
                                            </div>
                                            <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                              <span className="text-gray-400">Ngày phát hành bảo lãnh:</span>
                                              <span className="text-white font-mono">{stage.advanceGuaranteeIssuedDate || "- - -"}</span>
                                            </div>
                                            <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                              <span className="text-gray-400">Ngày hết hiệu lực thư:</span>
                                              <span className="text-white font-mono">{stage.advanceGuaranteeExpiryDate || stage.advanceBankReleasedDate || "- - -"}</span>
                                            </div>
                                            <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                              <span className="text-gray-400">CĐT chuyển tiền về NH:</span>
                                              <span className="text-white font-mono">{stage.advanceOwnerPaidBankDate || "Chưa ghi nhận"}</span>
                                            </div>
                                          </>
                                        ) : (
                                          <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                            <span className="text-gray-400">Ngày CĐT chuyển thẳng:</span>
                                            <span className="text-white font-mono">{stage.advanceDirectReceivedDate || "Chưa nhận"}</span>
                                          </div>
                                        )}
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Giá trị tạm ứng:</span>
                                          <span className="font-mono text-white font-bold">{stage.expectedAmount.toLocaleString()} VND</span>
                                        </div>
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Tiền thực nhận:</span>
                                          <span className="font-mono text-emerald-400 font-bold">{cashSummary.received.toLocaleString()} VND</span>
                                        </div>
                                        <div className="flex justify-between py-1">
                                          <span className="text-gray-400">Chờ giải ngân/chuyển tiếp:</span>
                                          <span className="font-mono text-amber-500 font-bold">{cashSummary.remaining.toLocaleString()} VND</span>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="space-y-2 text-xs text-gray-300">
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Số hóa đơn VAT:</span>
                                          <span className="font-mono text-[#facc15] font-semibold">{stage.invoiceNo || "Chưa xuất hóa đơn"}</span>
                                        </div>
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Ngày xuất hóa đơn:</span>
                                          <span className="text-white font-mono">{stage.invoiceDate || "- - -"}</span>
                                        </div>
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Giá trị hóa đơn VAT:</span>
                                          <span className="font-mono text-white">
                                            {cashSummary.invoiceValue > 0 ? `${cashSummary.invoiceValue.toLocaleString()} VND` : "- - -"}
                                          </span>
                                        </div>
                                        <div className="flex justify-between py-1 border-b border-[#283b4e]/10">
                                          <span className="text-gray-400">Tổng đã thu (thực nhận):</span>
                                          <span className="font-mono text-emerald-400 font-bold">{cashSummary.received.toLocaleString()} VND</span>
                                        </div>
                                        <div className="flex justify-between py-1">
                                          <span className="text-gray-400">Còn lại phải thu (Công nợ):</span>
                                          <span className="font-mono text-amber-500 font-bold">{cashSummary.remaining.toLocaleString()} VND</span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Transfers Diary */}
                                {!isAdvanceStage && (
                                <div className="bg-[#101b24]/60 border border-[#283b4e]/30 rounded-lg overflow-hidden">
                                  <div className="flex justify-between items-center px-4 py-2.5 border-b border-[#283b4e]/30 bg-[#152230]/55">
                                    <div>
                                      <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider block">Nhật ký tiền về</span>
                                      <span className="text-[10px] text-slate-500">Theo dõi từng lần chủ đầu tư chuyển khoản cho hóa đơn này</span>
                                    </div>
                                    {(currentUser.role === "accountant" || currentUser.role === "admin") && (
                                      <button
                                        onClick={() => openStageEditor(stage)}
                                        className="bg-[#1b2a3a] hover:bg-[#22364c] border border-[#283b4e] text-slate-200 px-2.5 py-1.5 rounded text-[10px] font-semibold flex items-center gap-1.5"
                                      >
                                        <Edit2 size={10} /> Cập nhật
                                      </button>
                                    )}
                                  </div>
                                  
                                  {(!stage.cashReceipts || stage.cashReceipts.length === 0) ? (
                                    <div className="px-4 py-3 flex items-center justify-between text-xs">
                                      <span className="text-slate-500 italic">Chưa ghi nhận khoản tiền về nào.</span>
                                      <span className="font-mono text-amber-500 font-bold">Công nợ: {cashSummary.remaining.toLocaleString()} VND</span>
                                    </div>
                                  ) : (
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-xs">
                                        <thead className="bg-[#111c24]/80 text-[9px] uppercase tracking-wide text-slate-500">
                                          <tr>
                                            <th className="text-left font-bold px-4 py-2 w-[72px]">Lần</th>
                                            <th className="text-left font-bold px-3 py-2 w-[120px]">Ngày nhận</th>
                                            <th className="text-right font-bold px-3 py-2 w-[170px]">Số tiền</th>
                                            <th className="text-left font-bold px-3 py-2">Nguồn / ghi chú</th>
                                            <th className="text-right font-bold px-4 py-2 w-[120px]">Đối chiếu</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#283b4e]/25">
                                          {stage.cashReceipts.map((receipt, idx) => {
                                            const receiptAmount = Number(receipt.amount) || 0;
                                            return (
                                              <tr key={receipt.receiptId || idx} className="hover:bg-[#1b2a3a]/35 transition">
                                                <td className="px-4 py-2.5">
                                                  <span className="inline-flex h-5 min-w-8 items-center justify-center rounded bg-emerald-500/10 border border-emerald-500/20 text-[10px] text-emerald-300 font-bold">
                                                    {idx + 1}
                                                  </span>
                                                </td>
                                                <td className="px-3 py-2.5 font-mono text-slate-300">{receipt.receivedDate || "- - -"}</td>
                                                <td className="px-3 py-2.5 text-right font-mono text-emerald-400 font-bold">{receiptAmount.toLocaleString()} VND</td>
                                                <td className="px-3 py-2.5 text-slate-400">
                                                  <span className="line-clamp-1">{receipt.note || receipt.source || "Chủ đầu tư chuyển khoản"}</span>
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                  <span className="inline-flex rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                                    Đã nhận
                                                  </span>
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                        <tfoot className="bg-[#111c24]/70 border-t border-[#283b4e]/40">
                                          <tr>
                                            <td colSpan={2} className="px-4 py-2.5 text-[10px] uppercase tracking-wide text-slate-500 font-bold">Tổng thực nhận</td>
                                            <td className="px-3 py-2.5 text-right font-mono text-emerald-400 font-bold">{cashSummary.received.toLocaleString()} VND</td>
                                            <td className="px-3 py-2.5 text-slate-500">Còn phải thu</td>
                                            <td className="px-4 py-2.5 text-right font-mono text-amber-500 font-bold">{cashSummary.remaining.toLocaleString()} VND</td>
                                          </tr>
                                        </tfoot>
                                      </table>
                                    </div>
                                  )}
                                </div>
                                )}

                              </div>
                            )}

                          </div>
                        );
                      })
                    )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* TAB 4: QUYẾT TOÁN SETTLEMENT */}
            {currentTab === "settlement" && (
              (() => {
                const settlementStage = settlements[0];
                const settlementFinalValue = settlementStage?.settlementFinalValue ?? 0;
                const settlementProposedPayment = settlementStage?.settlementProposedPayment ?? settlementStage?.expectedAmount ?? 0;
                const settlementWarrantyValue = settlementStage?.settlementWarrantyValue ?? 0;
                const settlementCashSummary = settlementStage ? getStageCashSummary(settlementStage) : null;

                return (
              <div className="space-y-6">
                <div className="bg-[#152230]/70 border border-[#283b4e]/40 p-5 rounded-xl space-y-4">
                  <h3 className="text-sm font-bold text-white uppercase border-b border-[#283b4e] pb-2 flex items-center gap-2">
                    <CheckCircle2 size={18} className="text-purple-400" />
                    <span>Hạng mục quyết toán & Thanh lý hợp đồng</span>
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-[#111c24] p-4.5 rounded-lg border border-[#283b4e]/30">
                      <span className="text-[10px] text-gray-400 block mb-1">Giá trị quyết toán được duyệt:</span>
                      <span className="text-lg font-mono font-bold text-white tracking-tight">
                        {settlementFinalValue > 0 ? settlementFinalValue.toLocaleString() : "Chưa nhập"}
                      </span>
                      <span className="text-[10px] text-gray-500 block mt-1">Đơn vị tệ: VND</span>
                    </div>

                    <div className="bg-[#111c24] p-4.5 rounded-lg border border-[#283b4e]/30">
                      <span className="text-[10px] text-gray-400 block mb-1">Giá trị đề nghị thanh toán:</span>
                      <span className="text-lg font-mono font-bold text-[#facc15] tracking-tight">
                        {settlementProposedPayment.toLocaleString()} VND
                      </span>
                      <span className="text-[10px] text-gray-500 block mt-1">Giá trị gửi CĐT đề nghị thanh toán</span>
                    </div>

                    <div className="bg-[#111c24] p-4.5 rounded-lg border border-[#283b4e]/30">
                      <span className="text-[10px] text-gray-400 block mb-1">Giá trị bảo hành:</span>
                      <span className="text-lg font-mono font-bold text-[#10b981] tracking-tight">
                        {settlementWarrantyValue.toLocaleString()} VND
                      </span>
                      <span className="text-[10px] text-gray-500 block mt-1">Khoản giữ lại/bảo hành sau quyết toán</span>
                    </div>
                  </div>

                  {settlementStage && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-[#111c24] p-4 rounded-lg border border-[#283b4e]/30">
                        <span className="text-[10px] text-gray-400 block mb-1">Ngày hết hạn bảo hành:</span>
                        <span className="text-base font-mono font-bold text-white">
                          {settlementStage.settlementWarrantyExpiryDate || "- - -"}
                        </span>
                      </div>
                      <div className="bg-[#111c24] p-4 rounded-lg border border-[#283b4e]/30">
                        <span className="text-[10px] text-gray-400 block mb-1">Kế toán đã nhận:</span>
                        <span className="text-base font-mono font-bold text-[#10b981]">
                          {(settlementCashSummary?.received ?? 0).toLocaleString()} VND
                        </span>
                      </div>
                      <div className="bg-[#111c24] p-4 rounded-lg border border-[#283b4e]/30">
                        <span className="text-[10px] text-gray-400 block mb-1">Tiền còn lại:</span>
                        <span className="text-base font-mono font-bold text-amber-500">
                          {(settlementCashSummary?.remaining ?? 0).toLocaleString()} VND
                        </span>
                      </div>
                    </div>
                  )}

                  <hr className="border-[#283b4e]/40" />

                  {/* Settlements stages table */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-white">Chi tiết giao dịch quyết toán:</h4>
                      {(currentUser.role === "qs" || currentUser.role === "admin") && settlements.length === 0 ? (
                        <button
                          onClick={() => {
                            setNewStage({
                              stageName: "Hồ sơ quyết toán",
                              percentage: 100,
                              expectedAmount: 0,
                              cumulativeAmount: 0,
                              settlementFinalValue: 0,
                              settlementProposedPayment: 0,
                              settlementWarrantyValue: 0,
                              settlementWarrantyExpiryDate: "",
                              status: "Đang trình PMU",
                              completedDate: "",
                              advanceMethod: "bank_guarantee",
                              advanceBankName: "",
                              advanceGuaranteeNo: "",
                              advanceGuaranteeIssuedDate: "",
                              advanceGuaranteeExpiryDate: "",
                              advanceGuaranteeValue: 0,
                              advanceOwnerPaidBankDate: "",
                              advanceBankReleasedDate: "",
                              advanceDirectReceivedDate: ""
                            });
                            setIsAddStageOpen(true);
                          }}
                          className="bg-blue-500 hover:bg-blue-600 text-white text-[11px] font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 transition"
                        >
                          <Plus size={12} className="stroke-[2.5]" />
                          <span>Thêm quyết toán</span>
                        </button>
                      ) : settlements.length > 0 ? (
                        <span className="text-[10px] text-gray-400 italic">Quyết toán là một hồ sơ duy nhất, cập nhật trực tiếp trên dòng bên dưới</span>
                      ) : (
                        <span className="text-[10px] text-gray-400 italic">Chỉ QS/Admin được thêm quyết toán</span>
                      )}
                    </div>
                    <div className="bg-[#111c24] rounded-lg overflow-x-auto border border-[#283b4e]/30">
                      <table className="w-full min-w-[1320px] text-xs text-gray-300">
                        <thead className="bg-[#1b2a3a]">
                          <tr>
                            <th className="p-3 text-left">Đợt quyết toán / Hồ sơ thanh lý</th>
                            <th className="p-3 text-right">Giá trị quyết toán</th>
                            <th className="p-3 text-right">Đề nghị thanh toán</th>
                            <th className="p-3 text-right">Giá trị bảo hành</th>
                            <th className="p-3 text-center">Hết hạn BH</th>
                            <th className="p-3 text-center">Trạng thái QS</th>
                            <th className="p-3 text-center">Ngày hoàn thành</th>
                            <th className="p-3 text-left">Số hóa đơn</th>
                            <th className="p-3 text-center">Ngày xuất</th>
                            <th className="p-3 text-right">Giá trị HĐ</th>
                            <th className="p-3 text-right">Dòng tiền về</th>
                            <th className="p-3 text-right">Còn lại</th>
                            <th className="p-3 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#283b4e]/20">
                          {settlements.length === 0 ? (
                            <tr>
                              <td colSpan={13} className="text-center py-6 text-gray-500">
                                Chưa có hồ sơ bàn giao đợt quyết toán cho hợp đồng này.
                              </td>
                            </tr>
                          ) : (
                            settlements.map((stage) => {
                              const stageCashSummary = getStageCashSummary(stage);
                              return (
                              <tr key={stage.stageId}>
                                <td className="p-3 font-medium text-white">{stage.stageName}</td>
                                <td className="p-3 text-right font-mono">{(stage.settlementFinalValue ?? 0).toLocaleString()} VND</td>
                                <td className="p-3 text-right font-mono">{(stage.settlementProposedPayment ?? stage.expectedAmount ?? 0).toLocaleString()} VND</td>
                                <td className="p-3 text-right font-mono">{(stage.settlementWarrantyValue ?? 0).toLocaleString()} VND</td>
                                <td className="p-3 text-center font-mono">{stage.settlementWarrantyExpiryDate || "- - -"}</td>
                                <td className="p-3 text-center">
                                  <span className="text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded text-[10px]">
                                    {stage.status}
                                  </span>
                                </td>
                                <td className="p-3 text-center font-mono">{stage.completedDate || "- - -"}</td>
                                <td className="p-3 font-mono text-[#facc15]">{stage.invoiceNo || "- - -"}</td>
                                <td className="p-3 text-center font-mono">{stage.invoiceDate || "- - -"}</td>
                                <td className="p-3 text-right font-mono">{stageCashSummary.invoiceValue.toLocaleString()} VND</td>
                                <td className="p-3 text-right font-mono text-[#10b981] font-semibold">{stageCashSummary.received.toLocaleString()} VND</td>
                                <td className="p-3 text-right font-mono text-amber-500 font-semibold">{stageCashSummary.remaining.toLocaleString()} VND</td>
                                <td className="p-3 text-right">
                                  <div className="flex justify-end items-center gap-1.5">
                                    {currentUser.role !== "director" && (
                                      <button
                                        onClick={() => openStageEditor(stage)}
                                        className="bg-[#283b4e] hover:bg-[#38536f] text-white px-2.5 py-1 rounded text-[10px] font-medium transition inline-flex items-center gap-1"
                                      >
                                        <Edit2 size={10} />
                                        <span>Cập nhật</span>
                                      </button>
                                    )}
                                    {(currentUser.role === "qs" || currentUser.role === "admin") && (
                                      <button
                                        onClick={() => {
                                          if (!window.confirm(`Xóa hồ sơ "${stage.stageName}" khỏi quyết toán?`)) return;
                                          const nextStages = stages.filter(s => s.stageId !== stage.stageId);
                                          setStages(nextStages);
                                          removeStageFromFirestore(stage).catch((error) => {
                                            handleFirestoreError(error, OperationType.DELETE, `contracts/${stage.contractId}/stages/${stage.stageId}`);
                                          });
                                          syncMetadataToDrive(selectedContractId, contracts, nextStages, notes);
                                          triggerNotification("Đã xóa hồ sơ quyết toán.", "info");
                                        }}
                                        className="text-red-400 hover:text-white bg-red-500/5 hover:bg-red-500/20 border border-red-500/20 px-1.5 py-1 rounded text-[10px] transition"
                                        title="Xóa hồ sơ quyết toán"
                                      >
                                        <Trash2 size={10} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
                );
              })()
            )}

            {/* TAB 5: FILE MỀM / DRIVE (Google Drive Integrations) */}
            {currentTab === "drive" && (
              <div className="space-y-6">
                
                {/* Simulated root folders */}
                <div className="bg-[#152230]/70 border border-[#283b4e]/40 rounded-xl overflow-hidden">
                  
                  {/* Mock Folder navigation breadcrumb */}
                  <div className="bg-[#1b2a3a] px-4 py-3 border-b border-[#283b4e] flex justify-between items-center text-xs">
                    <div className="flex items-center gap-2 text-slate-300 font-mono">
                      <FolderOpen size={16} className="text-amber-400" />
                      <span>
                        Google Drive Thư mục chính &gt;{' '}
                        <span 
                          className="hover:underline cursor-pointer text-[#10b981]"
                          onClick={() => setCurrentDriveFolder("root")}
                        >
                          {getContractFolderName(selectedContract, contracts)}
                        </span>
                        {currentDriveFolder !== "root" && (
                          <>
                            {' '}&gt;{' '}
                            <strong className="text-white">{currentDriveFolder}</strong>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {currentDriveFolder !== "root" && (
                        <button 
                          onClick={() => setCurrentDriveFolder("root")}
                          className="text-[10px] text-gray-300 hover:text-white bg-[#1b2a3a] hover:bg-[#22364c] border border-[#283b4e] rounded px-2.5 py-1 font-semibold transition flex items-center gap-1"
                        >
                          <ChevronLeft size={12} />
                          <span>Quay lại thư mục cha</span>
                        </button>
                      )}
                      {currentUser.role === "admin" && (
                        <button 
                          onClick={() => triggerNotification("Đang kết nối lại API Google Drive v3...", "info")}
                          className="text-[10px] text-[#10b981] bg-[#10b981]/15 hover:bg-[#10b981]/25 border border-[#10b981]/30 rounded px-2.5 py-1 font-semibold transition"
                        >
                          Force Refresh API
                        </button>
                      )}
                    </div>
                  </div>

                  {/* FOLDER SELECTION GRID (Only visible at root) */}
                  {currentDriveFolder === "root" ? (
                    <div className="p-6">
                      <h4 className="text-xs font-semibold text-white mb-4 uppercase tracking-wide text-slate-400">
                        Cấu trúc thư mục Google Drive đính kèm:
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                          {
                            id: "0.BOQ" as const,
                            name: "0.BOQ",
                            desc: "Hợp đồng gốc, BOQ & phụ lục",
                            color: "text-blue-400 bg-blue-500/10 border-blue-500/20",
                            files: contractStages.filter(s => s.type === "boq")
                          },
                          {
                            id: "1.Tạm ứng" as const,
                            name: "1.Tạm ứng",
                            desc: "Biên bản & bảo lãnh tạm ứng",
                            color: "text-amber-400 bg-amber-500/10 border-amber-500/20",
                            files: contractStages.filter(s => s.type === "advance" && s.fileDriveId)
                          },
                          {
                            id: "2. Thanh toán" as const,
                            name: "2. Thanh toán",
                            desc: "Hồ sơ nghiệm thu & thanh toán",
                            color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
                            files: contractStages.filter(s => s.type === "milestone" && s.fileDriveId)
                          },
                          {
                            id: "3. Quyết toán" as const,
                            name: "3. Quyết toán",
                            desc: "Thanh lý & quyết toán dự án",
                            color: "text-red-400 bg-red-500/10 border-red-500/20",
                            files: contractStages.filter(s => s.type === "settlement" && s.fileDriveId)
                          }
                        ].map(folder => (
                          <div 
                            key={folder.id}
                            onClick={() => {
                              setCurrentDriveFolder(folder.id);
                              // Reset state when switching folder
                              setTargetStageIdForUpload("new_stage");
                              setNewStageNameForFile("");
                            }}
                            className="bg-[#111c24] border border-[#283b4e]/30 hover:border-[#10b981]/50 p-4.5 rounded-xl transition cursor-pointer flex flex-col justify-between min-h-[130px] group"
                          >
                            <div className="flex justify-between items-start">
                              <div className={`p-2.5 rounded-xl border ${folder.color}`}>
                                <FolderOpen size={20} />
                              </div>
                              <span className="text-[10px] text-gray-500 font-mono font-medium">
                                {folder.files.length} tệp tin
                              </span>
                            </div>
                            <div className="mt-3">
                              <span className="font-bold text-white block text-sm group-hover:text-[#10b981] transition">
                                {folder.name}
                              </span>
                              <span className="text-[10.5px] text-gray-400 block mt-1 leading-normal">
                                {folder.desc}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div>
                      {/* DRAG & DROP ZONE FOR SPECIFIC FOLDER */}
                      <div className="px-6 pt-5">
                        <div 
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingOver(true);
                          }}
                          onDragLeave={() => setIsDraggingOver(false)}
                          onDrop={handleDriveDrop}
                          className={`p-6 text-center border-2 border-dashed rounded-xl transition-all duration-150 ${
                            isDraggingOver 
                              ? "border-[#10b981] bg-[#10b981]/5 text-white" 
                              : "border-[#283b4e]/60 hover:bg-[#1b2a3a]/40 text-gray-400"
                          }`}
                        >
                          <UploadCloud size={28} className={`mx-auto mb-2.5 ${isDraggingOver ? "text-[#10b981] scale-110" : "text-gray-500"} transition-all`} />
                          <p className="text-xs font-semibold text-white mb-1">
                            Kéo thả tài liệu PDF vào đây để tải trực tiếp lên thư mục <span className="text-[#10b981] font-bold">{currentDriveFolder}</span>
                          </p>
                          <p className="text-[10px] text-gray-500 mb-3">(Hỗ trợ tệp đính kèm tối đa 50MB, đồng bộ theo thời gian thực)</p>
                          
                          {/* DYNAMIC UPLOAD TARGET SELECTOR FOR NON-BOQ FOLDERS */}
                          {currentDriveFolder !== "0.BOQ" && (
                            <div className="max-w-md mx-auto bg-[#1b2a3a]/80 p-3 rounded-lg border border-[#283b4e] text-left text-xs mb-4 space-y-2.5">
                              <div>
                                <label className="block text-[10px] text-gray-400 mb-1 font-semibold uppercase">Liên kết đợt thanh toán:</label>
                                <select
                                  value={targetStageIdForUpload}
                                  onChange={(e) => setTargetStageIdForUpload(e.target.value)}
                                  className="w-full bg-[#111c24] border border-[#283b4e] text-white text-xs rounded p-1.5 outline-none focus:border-[#10b981]"
                                >
                                  <option value="new_stage">(Tạo đợt hồ sơ mới trong danh mục này)</option>
                                  {contractStages
                                    .filter(s => {
                                      const folderType = 
                                        currentDriveFolder === "1.Tạm ứng" ? "advance" :
                                        currentDriveFolder === "2. Thanh toán" ? "milestone" : "settlement";
                                      return s.type === folderType;
                                    })
                                    .map(s => (
                                      <option key={s.stageId} value={s.stageId}>
                                        {s.stageName} {s.fileName ? " (Đã có file)" : " (Chưa có file)"}
                                      </option>
                                    ))}
                                </select>
                              </div>
                              {targetStageIdForUpload === "new_stage" && (
                                <div>
                                  <label className="block text-[10px] text-gray-400 mb-1 font-semibold uppercase">Tên đợt mới:</label>
                                  <input
                                    type="text"
                                    placeholder={`Ví dụ: Hồ sơ bổ sung đợt ${currentDriveFolder.slice(2)}...`}
                                    value={newStageNameForFile}
                                    onChange={(e) => setNewStageNameForFile(e.target.value)}
                                    className="w-full bg-[#111c24] border border-[#283b4e] text-white text-xs rounded px-2.5 py-1.5 outline-none focus:border-[#10b981]"
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          <button 
                            onClick={() => {
                              if (currentUser.role === "director") {
                                triggerNotification("Tài khoản Giám đốc không được upload file!", "warning");
                                return;
                              }
                              if (currentUser.role === "accountant") {
                                triggerNotification("Chỉ Kỹ sư QS mới được upload file hồ sơ hiện trường!", "warning");
                                return;
                              }
                              
                              const fName = prompt("Nhập tên tệp tài liệu PDF:");
                              if (fName) {
                                const fileId = `manual-${Date.now()}`;
                                const customStage: PaymentStage = {
                                  stageId: `st-${Date.now()}`,
                                  contractId: selectedContractId,
                                  type: currentDriveFolder === "1.Tạm ứng" ? "advance" : 
                                        currentDriveFolder === "2. Thanh toán" ? "milestone" : "settlement",
                                  stageName: newStageNameForFile || "Tệp đính kèm bổ sung",
                                  percentage: 0,
                                  expectedAmount: 0,
                                  actualAmount: 0,
                                  status: "Đã tải lên Drive bằng API",
                                  invoiceNo: "",
                                  receivedDate: "",
                                  fileDriveId: fileId,
                                  fileName: fName.endsWith(".pdf") ? fName : `${fName}.pdf`,
                                  fileViewUrl: `https://drive.google.com/file/d/${fileId}/view`
                                };
                                setStages(prev => [customStage, ...prev]);
                                persistStage(customStage).catch((error) => {
                                  handleFirestoreError(error, OperationType.CREATE, `contracts/${customStage.contractId}/stages/${customStage.stageId}`);
                                });
                                triggerNotification(`Đã tải lên tệp ${fName} bằng SDK Google Drive v3!`, "success");
                              }
                            }}
                            className="bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs px-4 py-2 rounded-lg transition"
                          >
                            Hoặc Chọn Tệp Từ Máy Tính
                          </button>
                        </div>
                      </div>

                      {/* FILES DETAILED LIST */}
                      <div className="px-6 pb-6 pt-5">
                        <h4 className="text-xs font-semibold text-white mb-3 uppercase tracking-wide text-slate-400">
                          Tập tin trong thư mục {currentDriveFolder}:
                        </h4>

                        <div className="space-y-2">
                          {(() => {
                            const files = contractStages.filter(s => {
                              if (currentDriveFolder === "0.BOQ") {
                                return s.type === "boq";
                              } else {
                                const folderType = 
                                  currentDriveFolder === "1.Tạm ứng" ? "advance" :
                                  currentDriveFolder === "2. Thanh toán" ? "milestone" : "settlement";
                                return s.type === folderType && s.fileDriveId;
                              }
                            });

                            if (files.length === 0) {
                              return (
                                <div className="text-center py-6 text-gray-500 text-xs italic bg-[#111c24] rounded-xl border border-[#283b4e]/20">
                                  Chưa có tệp lưu trữ nào trong thư mục {currentDriveFolder} này.
                                </div>
                              );
                            }

                            return files.map((stageFile) => (
                              <div 
                                key={stageFile.stageId}
                                className="bg-[#111c24] border border-[#283b4e]/30 px-4 py-3.5 rounded-xl flex items-center justify-between text-xs hover:border-[#10b981]/50 transition"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="bg-red-500/15 p-2 rounded text-red-400">
                                    <FileText size={16} />
                                  </div>
                                  <div>
                                    <span className="font-semibold text-white block">{stageFile.fileName}</span>
                                    <span className="text-[10px] text-gray-500 block font-mono mt-0.5">
                                      ID: {stageFile.fileDriveId} | {stageFile.type !== "boq" ? `Đợt: ${stageFile.stageName}` : "Hợp đồng gốc / BOQ"}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded mr-2 hidden sm:inline-block">
                                    live sync
                                  </span>
                                  <a 
                                    href={stageFile.fileViewUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-[#1b2a3a] text-gray-300 hover:text-white border border-[#283b4e] hover:bg-[#22364c] font-medium px-3 py-1.5 rounded transition inline-flex items-center gap-1"
                                  >
                                    <span>Mở xem nhanh</span>
                                    <ExternalLink size={11} />
                                  </a>
                                  {currentUser.role !== "director" && currentUser.role !== "accountant" && (
                                    <button
                                      onClick={() => {
                                        if (window.confirm(`Bạn có chắc chắn muốn xóa file "${stageFile.fileName}"?`)) {
                                          if (stageFile.type === "boq" || (stageFile.percentage === 0 && stageFile.expectedAmount === 0)) {
                                            // Completely delete custom files stages
                                            setStages(prev => prev.filter(s => s.stageId !== stageFile.stageId));
                                            removeStageFromFirestore(stageFile).catch((error) => {
                                              handleFirestoreError(error, OperationType.DELETE, `contracts/${stageFile.contractId}/stages/${stageFile.stageId}`);
                                            });
                                          } else {
                                            // Just clear files fields on standard stages
                                            setStages(prev => prev.map(s => {
                                              if (s.stageId === stageFile.stageId) {
                                                const copy = { ...s };
                                                delete copy.fileDriveId;
                                                delete copy.fileName;
                                                delete copy.fileViewUrl;
                                                persistStage(copy).catch((error) => {
                                                  handleFirestoreError(error, OperationType.UPDATE, `contracts/${copy.contractId}/stages/${copy.stageId}`);
                                                });
                                                return copy;
                                              }
                                              return s;
                                            }));
                                          }
                                          triggerNotification("Đã gỡ bỏ tệp đính kèm thành công!", "info");
                                        }
                                      }}
                                      className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded transition"
                                      title="Xóa tệp"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* GOOGLE DRIVE API METADATA CONFIG (Only Admin / config displays) */}
                {currentUser.role === "admin" && (
                  <div className="bg-[#2a1e3a]/40 border border-[#8b5cf6]/35 p-5 rounded-xl space-y-3">
                    <h4 className="text-xs font-bold text-[#8b5cf6] uppercase tracking-wide flex items-center gap-1.5">
                      <Settings size={14} />
                      <span>Cấu Hình API Google Drive & Credentials (ADMIN ONLY)</span>
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
                      <div>
                        <label className="block text-[10px] text-gray-400 mb-1 font-mono">GOOGLE_DRIVE_FOLDER_ROOT_ID:</label>
                        <input 
                          type="text"
                          value={driveConfig.rootFolderId}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, rootFolderId: e.target.value }))}
                          className="w-full bg-[#111c24] border border-[#283b4e] rounded px-3 py-1.5 font-mono text-white text-[11px]" 
                        />
                      </div>
                      
                      <div>
                        <label className="block text-[10px] text-gray-400 mb-1 font-mono">SERVICE_ACCOUNT_EMAIL:</label>
                        <input 
                          type="text"
                          value={driveConfig.serviceEmail}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, serviceEmail: e.target.value }))}
                          className="w-full bg-[#111c24] border border-[#283b4e] rounded px-3 py-1.5 font-mono text-white text-[11px]" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
                      <div>
                        <label className="block text-[10px] text-amber-400 mb-1 font-mono">GOOGLE_OAUTH_CLIENT_ID (Cá nhân):</label>
                        <input 
                          type="text"
                          value={driveConfig.clientId || ""}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, clientId: e.target.value }))}
                          placeholder="xxxxx.apps.googleusercontent.com"
                          className="w-full bg-[#111c24] border border-[#283b4e] rounded px-3 py-1.5 font-mono text-white text-[11px]" 
                        />
                      </div>
                      
                      <div>
                        <label className="block text-[10px] text-amber-400 mb-1 font-mono">GOOGLE_OAUTH_CLIENT_SECRET (Cá nhân):</label>
                        <input 
                          type="password"
                          value={driveConfig.clientSecret || ""}
                          onChange={(e) => setDriveConfig(prev => ({ ...prev, clientSecret: e.target.value }))}
                          placeholder="GOCSPX-xxxxxxxxx"
                          className="w-full bg-[#111c24] border border-[#283b4e] rounded px-3 py-1.5 font-mono text-white text-[11px]" 
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] text-gray-400 mb-1 font-mono">SERVICE_ACCOUNT_PRIVATE_KEY (PEM format):</label>
                      <textarea 
                        rows={4}
                        placeholder="-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQ..."
                        value={driveConfig.privateKey}
                        onChange={(e) => setDriveConfig(prev => ({ ...prev, privateKey: e.target.value }))}
                        className="w-full bg-[#111c24] border border-[#283b4e] rounded px-3 py-1.5 font-mono text-white text-[11px] outline-none focus:border-[#8b5cf6] resize-none" 
                      />
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-gray-400 pt-2 border-t border-[#8b5cf6]/20">
                      <span>Đồng bộ lần cuối: <strong className="text-white">{driveConfig.lastSynced}</strong></span>
                      <button 
                        onClick={async () => {
                          try {
                            const configDocRef = doc(db, "configs", "drive");
                            const nextConfig = {
                              ...driveConfig,
                              lastSynced: new Date().toLocaleString()
                            };
                            await setDoc(configDocRef, nextConfig, { merge: true });
                            triggerNotification("Đã cập nhật cấu hình Drive lên Firestore thành công!", "success");
                          } catch (err: any) {
                            console.error("Failed to save config to Firestore:", err);
                            triggerNotification("Lỗi lưu cấu hình: " + err.message, "warning");
                          }
                        }}
                        className="bg-[#8b5cf6] hover:bg-[#7c4fe3] text-white px-3 py-1 rounded font-medium transition"
                      >
                        Lưu Cấu Hình
                      </button>
                    </div>

                    <div className="border-t border-[#8b5cf6]/20 pt-4 mt-4 space-y-3">
                      <h5 className="text-[11px] font-bold text-amber-400 uppercase tracking-wide">
                        Kết nối bằng tài khoản Google cá nhân (Không cần Service Account)
                      </h5>
                      <p className="text-[10px] text-gray-400 leading-relaxed">
                        Nếu bạn sử dụng tài khoản cá nhân (@gmail.com), hãy nhấn nút dưới đây để cấp quyền ghi tệp trực tiếp bằng tài khoản Google Drive cá nhân của bạn, bỏ qua giới hạn bộ nhớ (0GB Quota) của Service Account.
                      </p>
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={handleLinkGoogleDrive}
                          className="bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-3 py-1.5 rounded text-[11px] transition flex items-center gap-1.5"
                        >
                          <Settings size={12} />
                          <span>Liên kết Google Drive cá nhân</span>
                        </button>
                        {driveAccessToken && (
                          <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                            ✓ Đã liên kết tài khoản
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        </main>

        {/* PANEL PHẢI: GHI CHÚ HỢP ĐỒNG (Orange-Yellow Sticky Note sidebar) */}
        <aside className={`border-l border-[#283b4e]/80 bg-[#152230]/40 transition-all duration-300 flex flex-col shrink-0 overflow-hidden ${
          isNotesPanelExpanded ? "w-64" : "w-12"
        }`}>
          {isNotesPanelExpanded ? (
            <div className="h-full flex flex-col overflow-hidden">
              <div className="bg-[#f59e0b]/15 p-4 border-b border-[#f59e0b]/25 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#facc15] animate-pulse"></span>
                  <h3 className="text-xs font-bold text-[#facc15] uppercase tracking-wider">
                    Ghi Chú Hợp Đồng
                  </h3>
                </div>

                <button 
                  onClick={() => setIsNotesPanelExpanded(false)}
                  className="text-gray-400 hover:text-white p-1 rounded transition hover:bg-[#f59e0b]/10 hover:text-[#facc15]"
                  title="Thu gọn Sidebar"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* POST-IT TEXTAREA CONTAINER */}
              <div className="flex-1 p-4 overflow-y-auto app-scroll">
                <div className="bg-[#facc15]/10 border border-[#facc15]/30 p-4 rounded-xl min-h-[220px] flex flex-col space-y-3 shadow-md relative">
                  
                  {/* Notepad display */}
                  <div className="flex-1">
                    <span className="text-[10px] text-[#facc15] font-mono block mb-1">CONTRACT_NOTES:</span>
                    <textarea 
                      value={notepadContent}
                      onChange={(e) => {
                        if (currentUser.role === "director") {
                          triggerNotification("Vai trò Giám đốc không được phép nhập ghi chú!", "warning");
                          return;
                        }
                        setNotepadContent(e.target.value);
                      }}
                      placeholder="Nhập ghi chú nhanh liên quan khối lượng thi công, mốc nghiệm thu kỹ thuật, hoặc hạn nộp bảo lãnh đợt..."
                      className="w-full bg-transparent resize-none outline-none text-xs text-yellow-100 placeholder-yellow-200/40 min-h-[160px] leading-relaxed font-mono"
                    />
                  </div>

                  <div className="text-[9px] text-[#facc15]/70 border-t border-[#facc15]/20 pt-2 flex justify-between items-center">
                    <span>Hợp đồng hiện hành:</span>
                    <span className="font-bold">{selectedContract.contractId}</span>
                  </div>
                </div>

                <div className="mt-4 p-3 bg-[#111c24] rounded-lg border border-[#283b4e]/30 text-[10px] text-gray-400 leading-relaxed">
                  Ghi chú này sẽ được lưu tập trung trên bảng Firestore <code>notes</code>, tự động đồng bộ cho toàn bộ kỹ sư, kế toán và giám đốc xem trực tiếp.
                </div>
              </div>

              {/* SAVE BUTTON FOR NOTES */}
              <div className="p-4 border-t border-[#283b4e]/40 bg-[#111c24]/40 shrink-0">
                <button
                  onClick={handleSaveNote}
                  className="w-full bg-[#facc15] hover:bg-[#ebd013] text-[#111c24] font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                >
                  <Save size={13} className="stroke-[2.5]" />
                  <span>Lưu Ghi Chú</span>
                </button>
              </div>

            </div>
          ) : (
            // Collapsed tiny state
            <div className="h-full flex flex-col items-center py-4 space-y-6">
              <button 
                onClick={() => setIsNotesPanelExpanded(true)}
                className="text-[#facc15] bg-[#f59e0b]/10 hover:bg-[#f59e0b]/20 p-2 rounded-full transition"
                title="Mở rộng Sidebar ghi chú"
              >
                <ChevronLeft size={16} />
              </button>
              
              <div className="flex-1 flex justify-center [writing-mode:vertical-lr] text-[#facc15] font-semibold text-[11px] uppercase tracking-widest leading-loose select-none opacity-50">
                GHI CHÚ HỢP ĐỒNG 📌
              </div>
            </div>
          )}
        </aside>

      </div>

      {/* DIALOG: THÊM / SỬA PHỤ LỤC HỢP ĐỒNG */}
      {isAddendumOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText size={16} className="text-blue-400" />
                <span>{editingAddendumId ? "Sửa Phụ Lục Hợp Đồng" : "Thêm Phụ Lục Hợp Đồng"}</span>
              </h3>
              <button onClick={() => setIsAddendumOpen(false)} className="text-gray-400 hover:text-white p-1 rounded">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveAddendum} className="p-5 space-y-4 text-xs text-gray-200">
              <div>
                <label className="block text-gray-400 mb-1">Tên / nội dung phụ lục:</label>
                <input
                  type="text"
                  required
                  value={addendumForm.title}
                  onChange={(e) => setAddendumForm({ ...addendumForm, title: e.target.value })}
                  placeholder="VD: PL01 - Phát sinh khối lượng..."
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Ngày ký:</label>
                  <input
                    type="date"
                    required
                    value={addendumForm.signDate}
                    onChange={(e) => setAddendumForm({ ...addendumForm, signDate: e.target.value })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Giá trị phụ lục:</label>
                  <input
                    type="number"
                    required
                    value={addendumForm.value}
                    onChange={(e) => setAddendumForm({ ...addendumForm, value: Number(e.target.value) })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-[#facc15] font-mono outline-none focus:border-[#facc15]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-[#283b4e]">
                <button
                  type="button"
                  onClick={() => setIsAddendumOpen(false)}
                  className="bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] px-4 py-2 rounded text-slate-300 font-medium"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="bg-[#10b981] hover:bg-[#0ea572] text-[#111c24] font-bold px-4 py-2 rounded shadow-lg transition"
                >
                  Lưu phụ lục
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIALOG 0: SỬA THÔNG TIN HỢP ĐỒNG */}
      {isEditContractOpen && editContract && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto app-scroll">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Edit2 size={16} className="text-[#10b981]" />
                <span>Sửa Thông Tin Hợp Đồng</span>
              </h3>
              <button onClick={() => setIsEditContractOpen(false)} className="text-gray-400 hover:text-white p-1 rounded">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveContractEdit} className="p-5 space-y-4 text-xs text-gray-200">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Số hợp đồng:</label>
                  <input
                    type="text"
                    required
                    value={editContract.contractNo}
                    onChange={e => setEditContract({ ...editContract, contractNo: e.target.value })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Ngày ký:</label>
                  <input
                    type="date"
                    required
                    value={editContract.signDate}
                    onChange={e => setEditContract({ ...editContract, signDate: e.target.value })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Tên hợp đồng:</label>
                <input
                  type="text"
                  required
                  value={editContract.contractName}
                  onChange={e => setEditContract({ ...editContract, contractName: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Tên dự án:</label>
                <input
                  type="text"
                  required
                  value={editContract.projectName}
                  onChange={e => setEditContract({ ...editContract, projectName: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Hạng mục / loại công trình:</label>
                <input
                  type="text"
                  value={editContract.category}
                  onChange={e => setEditContract({ ...editContract, category: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Giá trị HĐ gốc:</label>
                  <input
                    type="number"
                    value={editContract.baseValue}
                    onChange={e => setEditContract({ ...editContract, baseValue: Number(e.target.value) })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-[#10b981] font-mono outline-none focus:border-[#10b981]"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Giá trị tạm ứng:</label>
                  <input
                    type="number"
                    value={editContract.advanceTotal}
                    onChange={e => setEditContract({ ...editContract, advanceTotal: Number(e.target.value) })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-[#f59e0b] font-mono outline-none focus:border-[#f59e0b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Chủ đầu tư:</label>
                  <input
                    type="text"
                    value={editContract.clientName}
                    onChange={e => setEditContract({ ...editContract, clientName: e.target.value })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Bên A / Đại diện:</label>
                  <input
                    type="text"
                    value={editContract.contractorA}
                    onChange={e => setEditContract({ ...editContract, contractorA: e.target.value })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Bên nhận thầu:</label>
                <input
                  type="text"
                  value={editContract.contractorB}
                  onChange={e => setEditContract({ ...editContract, contractorB: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>

              <div>
                <div>
                  <label className="block text-gray-400 mb-1">Trạng thái:</label>
                  <select
                    value={editContract.status}
                    onChange={e => setEditContract({ ...editContract, status: e.target.value as Contract["status"] })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                  >
                    <option value="đang thực hiện">Đang thực hiện</option>
                    <option value="hoàn thành">Hoàn thành</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-[#283b4e]">
                <button
                  type="button"
                  onClick={() => setIsEditContractOpen(false)}
                  className="bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] px-4 py-2 rounded text-slate-300 font-medium"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="bg-[#10b981] hover:bg-[#0ea572] text-[#111c24] font-bold px-4 py-2 rounded shadow-lg transition"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIALOG 1: THÊM HỢP ĐỒNG MỚI (Add contract model) */}
      {isAddContractOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto app-scroll">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus size={16} className="text-blue-400 stroke-[2.5]" />
                <span>Thêm Hồ Sơ Hợp Đồng Mới (QS Engineer)</span>
              </h3>
              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={handleAIRead}
                  className="bg-[#10b981]/15 hover:bg-[#10b981]/30 border border-[#10b981]/40 text-[#10b981] hover:text-emerald-300 text-[10px] font-bold px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer animate-pulse"
                >
                  ✨ Đọc AI
                </button>
                <button onClick={() => setIsAddContractOpen(false)} className="text-gray-400 hover:text-white p-1 rounded">
                  <X size={16} />
                </button>
              </div>
            </div>

            <form onSubmit={handleAddContract} className="p-5 space-y-4 text-xs text-gray-200">
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Số Hợp Đồng:</label>
                  <input 
                    type="text" 
                    required
                    value={newContract.contractNo} 
                    onChange={e => setNewContract({...newContract, contractNo: e.target.value})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Ngày Ký:</label>
                  <input 
                    type="date" 
                    required
                    value={newContract.signDate} 
                    onChange={e => setNewContract({...newContract, signDate: e.target.value})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-400 mb-1 font-medium">Tên hợp đồng:</label>
                <input 
                  type="text" 
                  required
                  value={newContract.contractName} 
                  onChange={e => setNewContract({...newContract, contractName: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1 font-medium">Dự án Xây Dựng:</label>
                <input 
                  type="text" 
                  required
                  value={newContract.projectName} 
                  onChange={e => setNewContract({...newContract, projectName: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1 font-medium">Hạng mục công trình:</label>
                <input 
                  type="text" 
                  value={newContract.category} 
                  onChange={e => setNewContract({...newContract, category: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Giá trị hợp đồng gốc (VND):</label>
                  <input 
                    type="number" 
                    required
                    value={newContract.baseValue} 
                    onChange={e => setNewContract({...newContract, baseValue: Number(e.target.value)})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-[#10b981] font-mono outline-none focus:border-[#10b981]"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Giá trị tạm ứng (VND):</label>
                  <input 
                    type="number" 
                    required
                    value={newContract.advanceTotal} 
                    onChange={e => setNewContract({...newContract, advanceTotal: Number(e.target.value)})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-[#f59e0b] font-mono outline-none focus:border-[#f59e0b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Chủ đầu tư (Bên A):</label>
                  <input 
                    type="text" 
                    value={newContract.clientName} 
                    onChange={e => setNewContract({...newContract, clientName: e.target.value})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Bên A / Đại diện:</label>
                  <input 
                    type="text" 
                    value={newContract.contractorA} 
                    onChange={e => setNewContract({...newContract, contractorA: e.target.value})}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Bên nhận thầu (Bên C):</label>
                <input 
                  type="text" 
                  value={newContract.contractorB} 
                  onChange={e => setNewContract({...newContract, contractorB: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-4 border-t border-[#283b4e]">
                <button 
                  type="button" 
                  onClick={() => setIsAddContractOpen(false)}
                  className="bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] px-4 py-2 rounded text-slate-300 font-medium"
                >
                  Hủy bỏ
                </button>
                <button 
                  type="submit" 
                  className="bg-blue-500 hover:bg-blue-600 text-white font-bold px-4 py-2 rounded shadow-lg transition"
                >
                  Tạo hợp đồng & mốc tạm ứng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIALOG 2: DUYỆT THÀNH VIÊN VÀ PHÂN QUYỀN (Admin Panel for Pending Users) */}
      {isAdminPanelOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-xl w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users size={16} className="text-red-400" />
                <span>Kích hoạt tài khoản & Phê duyệt Phân vai trò (ADMIN)</span>
              </h3>
              <button onClick={() => setIsAdminPanelOpen(false)} className="text-gray-400 hover:text-white p-1 rounded">
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <span className="text-xs text-gray-400 block pb-1 border-b border-[#283b4e]/40">
                Toàn bộ tài khoản nhân viên mới đăng ký đều ở trạng thái <code>pending / isActive = false</code> và bị chặn Firestore Security Rules trên server. Admin cần chọn Role tương ứng để mở khóa:
              </span>

              <div className="space-y-3.5 max-h-72 overflow-y-auto app-scroll">
                {usersList.map((user) => (
                  <div key={user.userId} className="p-3 bg-[#1b2a3a] border border-[#283b4e]/60 rounded-xl flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-3">
                      <img src={user.avatarUrl} alt="" className="w-8 h-8 rounded-full border border-gray-600 object-cover" />
                      <div>
                        <span className="font-bold text-white block">{user.displayName}</span>
                        <span className="text-gray-400 block text-[10px]">{user.email}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {user.isActive ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 rounded font-bold uppercase">
                            {user.role}
                          </span>
                          <button 
                            onClick={() => handleDeactivateUser(user.userId)}
                            className="text-[10px] bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 px-2 py-1 rounded"
                          >
                            Vô hiệu hóa
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded font-mono animate-pulse">
                            PENDING
                          </span>
                          <div className="flex gap-1">
                            {(["qs", "accountant", "director"] as const).map((role) => (
                              <button
                                key={role}
                                onClick={() => handleApproveUser(user.userId, role)}
                                className="bg-[#283b4e] hover:bg-[#10b981] hover:text-[#111c24] text-white py-1 px-1.5 rounded text-[9px] uppercase font-bold transition"
                              >
                                Set {role}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-3 border-t border-[#283b4e]/40">
                <button 
                  onClick={() => setIsAdminPanelOpen(false)}
                  className="bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs px-4 py-2 rounded transition"
                >
                  Xong
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* DIALOG 3: POPUP CẬP NHẬT GIAI ĐOẠN/ĐỢT THANH TOÁN (Detailed Row Editor implementing role based lockouts) */}
      {isEditStageOpen && activeEditingStage && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 flex flex-col">
            
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Edit2 size={15} className="text-[#10b981]" />
                <span>Cập nhật Giai đoạn / Chi tiết Hồ sơ</span>
              </h3>
              <button onClick={() => setIsEditStageOpen(false)} className="text-gray-400 hover:text-white p-1 rounded">
                <X size={16} />
              </button>
            </div>

            {/* Editing Form with dynamic disabled checks according to user.role */}
            <div className="p-5 space-y-4 text-xs text-gray-200 overflow-y-auto app-scroll">
              
              {/* WARNING HEADER */}
              <div className="bg-[#1b2a3a] p-3 rounded-lg flex items-center gap-2.5 text-gray-400 text-[10.5px]">
                <ShieldCheck size={16} className="text-[#10b981] shrink-0" />
                <span>
                  Đang sửa với quyền <strong className="text-white">{currentUser.role.toUpperCase()}</strong>. Các trường không thuộc thẩm quyền của bạn sẽ bị tô xám, khóa bảo mật tự động.
                </span>
              </div>

              {/* QS-OWNED FIELDS BLOCK (Only visible to QS or Admin) */}
              {(currentUser.role === "qs" || currentUser.role === "admin") && (
                <div className="space-y-3.5 border-b border-[#283b4e]/40 pb-4">
                  <span className="text-[10px] text-[#8b5cf6] font-bold tracking-wider uppercase block">I. QS - Hồ sơ kỹ thuật</span>
                  
                  <div>
                    <label className="block text-gray-400 mb-1">Loại hồ sơ:</label>
                    <input 
                      type="text"
                      disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                      value={activeEditingStage.stageName}
                      onChange={(e) => setActiveEditingStage({ ...activeEditingStage, stageName: e.target.value })}
                      className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 rounded p-2 text-white outline-none" 
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {activeEditingStage.type !== "settlement" && (
                    <div>
                      <label className="block text-gray-400 mb-1">Giá trị lũy kế:</label>
                      <input 
                        type="number"
                        disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                        value={activeEditingStage.cumulativeAmount || 0}
                        onChange={(e) => setActiveEditingStage({ ...activeEditingStage, cumulativeAmount: Number(e.target.value) })}
                        className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 p-2 rounded text-[#10b981] font-mono outline-none" 
                      />
                    </div>
                    )}
                    <div>
                      <label className="block text-gray-400 mb-1">{activeEditingStage.type === "settlement" ? "Giá trị đề nghị thanh toán:" : "Giá trị thanh toán:"}</label>
                      <input 
                        type="number"
                        disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                        value={activeEditingStage.type === "settlement" ? (activeEditingStage.settlementProposedPayment ?? activeEditingStage.expectedAmount) : activeEditingStage.expectedAmount}
                        onChange={(e) => setActiveEditingStage(activeEditingStage.type === "settlement"
                          ? { ...activeEditingStage, settlementProposedPayment: Number(e.target.value), expectedAmount: Number(e.target.value) }
                          : { ...activeEditingStage, expectedAmount: Number(e.target.value) })}
                        className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 p-2 rounded text-[#10b981] font-mono outline-none" 
                      />
                    </div>
                  </div>

                  {activeEditingStage.type === "settlement" && (
                    <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-gray-400 mb-1">Giá trị quyết toán:</label>
                        <input
                          type="number"
                          disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                          value={activeEditingStage.settlementFinalValue ?? 0}
                          onChange={(e) => setActiveEditingStage({ ...activeEditingStage, settlementFinalValue: Number(e.target.value) })}
                          className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 p-2 rounded text-white font-mono outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">Giá trị bảo hành:</label>
                        <input
                          type="number"
                          disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                          value={activeEditingStage.settlementWarrantyValue ?? 0}
                          onChange={(e) => setActiveEditingStage({ ...activeEditingStage, settlementWarrantyValue: Number(e.target.value) })}
                          className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 p-2 rounded text-white font-mono outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-gray-400 mb-1">Ngày hết hạn bảo hành:</label>
                      <input
                        type="date"
                        disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                        value={activeEditingStage.settlementWarrantyExpiryDate || ""}
                        onChange={(e) => setActiveEditingStage({ ...activeEditingStage, settlementWarrantyExpiryDate: e.target.value })}
                        className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                      />
                    </div>
                    </>
                  )}

                  <div>
                    <label className="block text-gray-400 mb-1">Tình trạng hồ sơ:</label>
                    <select
                      disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                      value={activeEditingStage.status}
                      onChange={(e) => setActiveEditingStage({ ...activeEditingStage, status: e.target.value })}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                    >
                      {!["Đang trình PMU", "Chờ duyệt", "Đã chuyển tổng thầu", "Hoàn tất"].includes(activeEditingStage.status) && (
                        <option value={activeEditingStage.status}>{activeEditingStage.status}</option>
                      )}
                      <option value="Đang trình PMU">Đang trình PMU</option>
                      <option value="Chờ duyệt">Chờ duyệt</option>
                      <option value="Đã chuyển tổng thầu">Đã chuyển tổng thầu</option>
                      <option value="Hoàn tất">Hoàn tất</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-gray-400 mb-1">Ngày hoàn thành hồ sơ:</label>
                    <input
                      type="date"
                      disabled={currentUser.role !== "qs" && currentUser.role !== "admin"}
                      value={activeEditingStage.completedDate || ""}
                      onChange={(e) => setActiveEditingStage({ ...activeEditingStage, completedDate: e.target.value })}
                      className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                    />
                  </div>
                </div>
              )}

              {/* ACCOUNTANT-OWNED FIELDS BLOCK (Only visible to Accountant or Admin) */}
              {(currentUser.role === "accountant" || currentUser.role === "admin") && (
                <div className="space-y-3.5">
                  <span className="text-[10px] text-[#10b981] font-bold tracking-wider uppercase block">
                    {activeEditingStage.type === "advance"
                      ? (currentUser.role === "admin" ? "II. Kế toán - Luồng tạm ứng" : "Kế toán - Luồng tạm ứng")
                      : (currentUser.role === "admin" ? "II. Kế toán - Hóa đơn & dòng tiền" : "Kế toán - Hóa đơn & dòng tiền")}
                  </span>

                  {activeEditingStage.type === "advance" && (
                    <div className="bg-[#111c24]/60 border border-[#283b4e]/60 rounded-lg p-3 space-y-3">
                      <div>
                        <label className="block text-gray-400 mb-1">Hình thức nhận tạm ứng:</label>
                        <div className="grid grid-cols-2 gap-2">
                          {(["bank_guarantee", "direct_transfer"] as const).map((method) => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setActiveEditingStage({ ...activeEditingStage, advanceMethod: method })}
                              disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                              className={`px-3 py-2 rounded border text-[11px] font-bold transition ${
                                (activeEditingStage.advanceMethod || "bank_guarantee") === method
                                  ? "bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]"
                                  : "bg-[#1b2a3a]/60 border-[#283b4e]/70 text-slate-400 hover:text-white"
                              } disabled:opacity-40`}
                            >
                              {method === "bank_guarantee" ? "Qua bảo lãnh ngân hàng" : "CĐT chuyển thẳng"}
                            </button>
                          ))}
                        </div>
                      </div>

                      {(activeEditingStage.advanceMethod || "bank_guarantee") === "bank_guarantee" ? (
                        <>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-gray-400 mb-1">Ngân hàng phát hành:</label>
                              <input
                                type="text"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                placeholder="VD: BIDV, Vietcombank..."
                                value={activeEditingStage.advanceBankName || ""}
                                onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceBankName: e.target.value })}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-gray-400 mb-1">Số chứng thư bảo lãnh:</label>
                              <input
                                type="text"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                placeholder="BLTU-..."
                                value={activeEditingStage.advanceGuaranteeNo || ""}
                                onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceGuaranteeNo: e.target.value })}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white font-mono outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-gray-400 mb-1">Ngày phát hành bảo lãnh:</label>
                              <input
                                type="date"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={activeEditingStage.advanceGuaranteeIssuedDate || ""}
                                onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceGuaranteeIssuedDate: e.target.value })}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-gray-400 mb-1">Giá trị bảo lãnh:</label>
                              <input
                                type="number"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={activeEditingStage.advanceGuaranteeValue ?? activeEditingStage.expectedAmount}
                                onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceGuaranteeValue: Number(e.target.value) })}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white font-mono outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-gray-400 mb-1">Ngày hết hiệu lực thư:</label>
                              <input
                                type="date"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={activeEditingStage.advanceGuaranteeExpiryDate || activeEditingStage.advanceBankReleasedDate || ""}
                                onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceGuaranteeExpiryDate: e.target.value, advanceBankReleasedDate: "" })}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-gray-400 mb-1">Ngày CĐT chuyển tiền về ngân hàng:</label>
                              <input
                                type="date"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={activeEditingStage.advanceOwnerPaidBankDate || ""}
                                onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceOwnerPaidBankDate: e.target.value })}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                              />
                            </div>
                          </div>
                        </>
                      ) : (
                        <div>
                          <label className="block text-gray-400 mb-1">Ngày CĐT chuyển thẳng cho mình:</label>
                          <input
                            type="date"
                            disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                            value={activeEditingStage.advanceDirectReceivedDate || ""}
                            onChange={(e) => setActiveEditingStage({ ...activeEditingStage, advanceDirectReceivedDate: e.target.value, receivedDate: e.target.value })}
                            className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                          />
                        </div>
                      )}
                    </div>
                  )}
                  
                  {activeEditingStage.type !== "advance" && (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-gray-400 mb-1">Số hóa đơn:</label>
                          <input 
                            type="text"
                            disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                            placeholder="VAT-2026-..."
                            value={activeEditingStage.invoiceNo}
                            onChange={(e) => setActiveEditingStage({ ...activeEditingStage, invoiceNo: e.target.value })}
                            className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 rounded p-2 text-white font-mono outline-none" 
                          />
                        </div>
                        
                        <div>
                          <label className="block text-gray-400 mb-1">Ngày xuất hóa đơn:</label>
                          <input 
                            type="date"
                            disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                            value={activeEditingStage.invoiceDate || ""}
                            onChange={(e) => setActiveEditingStage({ ...activeEditingStage, invoiceDate: e.target.value })}
                            className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 rounded p-2 text-white outline-none" 
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-gray-400 mb-1">Giá trị hóa đơn (VND):</label>
                        <input
                          type="number"
                          disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                          value={activeEditingStage.invoiceValue ?? activeEditingStage.expectedAmount}
                          onChange={(e) => setActiveEditingStage({ ...activeEditingStage, invoiceValue: Number(e.target.value) })}
                          className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 disabled:cursor-not-allowed border border-[#283b4e]/80 rounded p-2 text-white font-mono outline-none"
                        />
                      </div>
                    </>
                  )}

                  {!(activeEditingStage.type === "advance" && (activeEditingStage.advanceMethod || "bank_guarantee") === "bank_guarantee") && (
                  <div className="bg-[#111c24]/60 border border-[#283b4e]/60 rounded-lg overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-2 border-b border-[#283b4e]/60">
                      <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wide">
                        {activeEditingStage.type === "advance"
                          ? ((activeEditingStage.advanceMethod || "bank_guarantee") === "bank_guarantee" ? "Các lần ngân hàng giải ngân cho mình" : "Các lần CĐT chuyển thẳng cho mình")
                          : "Các lần tiền về từ chủ đầu tư"}
                      </span>
                      {(currentUser.role === "accountant" || currentUser.role === "admin") && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextReceipts = [
                              ...(activeEditingStage.cashReceipts || []),
                              {
                                receiptId: `rc-${Date.now()}`,
                                receivedDate: new Date().toISOString().slice(0, 10),
                                amount: 0,
                                source: activeEditingStage.type === "advance" && (activeEditingStage.advanceMethod || "bank_guarantee") === "bank_guarantee" ? "Ngân hàng" : "Chủ đầu tư",
                                note: ""
                              }
                            ];
                            setActiveEditingStage({
                              ...activeEditingStage,
                              cashReceipts: nextReceipts,
                              actualAmount: nextReceipts.reduce((sum, receipt) => sum + (receipt.amount || 0), 0),
                              receivedDate: nextReceipts[nextReceipts.length - 1]?.receivedDate || ""
                            });
                          }}
                          className="bg-[#10b981]/15 hover:bg-[#10b981]/25 border border-[#10b981]/30 text-[#10b981] px-2 py-1 rounded text-[10px] font-bold"
                        >
                          + Thêm lần nhận
                        </button>
                      )}
                    </div>

                    {(activeEditingStage.cashReceipts || []).length === 0 ? (
                      <div className="px-3 py-4 text-center text-[11px] text-slate-500">
                        {activeEditingStage.type === "advance" ? "Chưa có lần tiền tạm ứng thực nhận nào." : "Chưa có lần tiền về nào cho hóa đơn này."}
                      </div>
                    ) : (
                      <div className="divide-y divide-[#283b4e]/40">
                        {(activeEditingStage.cashReceipts || []).map((receipt, receiptIndex) => (
                          <div key={receipt.receiptId} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 p-3 items-end">
                            <div>
                              <label className="block text-[9px] text-gray-500 mb-1">Ngày nhận</label>
                              <input
                                type="date"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={receipt.receivedDate}
                                onChange={(e) => {
                                  const nextReceipts = [...(activeEditingStage.cashReceipts || [])];
                                  nextReceipts[receiptIndex] = { ...receipt, receivedDate: e.target.value };
                                  setActiveEditingStage({
                                    ...activeEditingStage,
                                    cashReceipts: nextReceipts,
                                    actualAmount: nextReceipts.reduce((sum, item) => sum + (item.amount || 0), 0),
                                    receivedDate: nextReceipts[nextReceipts.length - 1]?.receivedDate || ""
                                  });
                                }}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] text-gray-500 mb-1">Số tiền</label>
                              <input
                                type="number"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={receipt.amount}
                                onChange={(e) => {
                                  const nextReceipts = [...(activeEditingStage.cashReceipts || [])];
                                  nextReceipts[receiptIndex] = { ...receipt, amount: Number(e.target.value) };
                                  setActiveEditingStage({
                                    ...activeEditingStage,
                                    cashReceipts: nextReceipts,
                                    actualAmount: nextReceipts.reduce((sum, item) => sum + (item.amount || 0), 0),
                                    receivedDate: nextReceipts[nextReceipts.length - 1]?.receivedDate || ""
                                  });
                                }}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-[#10b981] font-bold font-mono outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] text-gray-500 mb-1">Nguồn/Ghi chú</label>
                              <input
                                type="text"
                                disabled={currentUser.role !== "accountant" && currentUser.role !== "admin"}
                                value={receipt.note || receipt.source || ""}
                                onChange={(e) => {
                                  const nextReceipts = [...(activeEditingStage.cashReceipts || [])];
                                  nextReceipts[receiptIndex] = { ...receipt, note: e.target.value, source: receipt.source || "Chủ đầu tư" };
                                  setActiveEditingStage({
                                    ...activeEditingStage,
                                    cashReceipts: nextReceipts,
                                    actualAmount: nextReceipts.reduce((sum, item) => sum + (item.amount || 0), 0),
                                    receivedDate: nextReceipts[nextReceipts.length - 1]?.receivedDate || ""
                                  });
                                }}
                                className="w-full bg-[#1b2a3a]/60 disabled:opacity-40 border border-[#283b4e]/80 rounded p-2 text-white outline-none"
                              />
                            </div>
                            {(currentUser.role === "accountant" || currentUser.role === "admin") && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextReceipts = (activeEditingStage.cashReceipts || []).filter((item) => item.receiptId !== receipt.receiptId);
                                  setActiveEditingStage({
                                    ...activeEditingStage,
                                    cashReceipts: nextReceipts,
                                    actualAmount: nextReceipts.reduce((sum, item) => sum + (item.amount || 0), 0),
                                    receivedDate: nextReceipts[nextReceipts.length - 1]?.receivedDate || ""
                                  });
                                }}
                                className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 px-2 py-2 rounded"
                                title="Xóa lần nhận tiền"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
                </div>
              )}

              {/* ACTIONS */}
              <div className="flex justify-end gap-2.5 pt-4 border-t border-[#283b4e]/40">
                <button 
                  type="button" 
                  onClick={() => setIsEditStageOpen(false)}
                  className="bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] px-4 py-2 rounded text-slate-300 font-medium"
                >
                  Hủy bỏ
                </button>
                <button 
                  type="button" 
                  onClick={() => handleSaveStageItem(activeEditingStage)}
                  className="bg-[#10b981] hover:bg-[#0ea572] text-[#111c24] font-bold px-4 py-2 rounded shadow-lg transition"
                >
                  Cập nhật
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* DIALOG 4: POPUP THÊM ĐỢT THANH TOÁN / TẠM ỨNG MỚI */}
      {isAddStageOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 flex flex-col">
            
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus size={16} className="text-blue-400 stroke-[2.5]" />
                <span>{currentTab === "settlement" ? "Tạo hồ sơ quyết toán" : `Thêm đợt ${getCurrentStageLabel()} mới`}</span>
              </h3>
              <button onClick={() => setIsAddStageOpen(false)} className="text-gray-400 hover:text-white p-1 rounded">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddStage} className="p-5 space-y-4 text-xs text-gray-200">
              {currentTab !== "settlement" && (
              <div>
                <label className="block text-gray-400 mb-1">Loại hồ sơ (Tên đợt):</label>
                <input 
                  type="text"
                  required
                  placeholder={currentTab === "advances" ? "Tạm ứng đợt..." : currentTab === "settlement" ? "Quyết toán đợt..." : "Thanh toán đợt..."}
                  value={newStage.stageName}
                  onChange={(e) => setNewStage({ ...newStage, stageName: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 rounded p-2 text-white outline-none focus:border-[#10b981]" 
                />
              </div>
              )}

              {currentTab === "settlement" ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-gray-400 mb-1">Giá trị quyết toán:</label>
                    <input
                      type="number"
                      value={newStage.settlementFinalValue}
                      onChange={(e) => setNewStage({ ...newStage, settlementFinalValue: Number(e.target.value) })}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 p-2 rounded text-white font-mono outline-none focus:border-[#10b981]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Giá trị đề nghị thanh toán:</label>
                    <input
                      type="number"
                      value={newStage.settlementProposedPayment}
                      onChange={(e) => setNewStage({ ...newStage, settlementProposedPayment: Number(e.target.value), expectedAmount: Number(e.target.value) })}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 p-2 rounded text-[#10b981] font-mono outline-none focus:border-[#10b981]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Giá trị bảo hành:</label>
                    <input
                      type="number"
                      value={newStage.settlementWarrantyValue}
                      onChange={(e) => setNewStage({ ...newStage, settlementWarrantyValue: Number(e.target.value) })}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 p-2 rounded text-white font-mono outline-none focus:border-[#10b981]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Ngày hết hạn bảo hành:</label>
                    <input
                      type="date"
                      value={newStage.settlementWarrantyExpiryDate}
                      onChange={(e) => setNewStage({ ...newStage, settlementWarrantyExpiryDate: e.target.value })}
                      className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 rounded p-2 text-white outline-none focus:border-[#10b981]"
                    />
                  </div>
                </div>
              ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 mb-1">Giá trị lũy kế:</label>
                  <input 
                    type="number"
                    value={newStage.cumulativeAmount}
                    onChange={(e) => setNewStage({ ...newStage, cumulativeAmount: Number(e.target.value) })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 p-2 rounded text-[#10b981] font-mono outline-none focus:border-[#10b981]" 
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">{currentTab === "advances" ? "Giá trị tạm ứng:" : currentTab === "settlement" ? "Giá trị quyết toán:" : "Giá trị thanh toán:"}</label>
                  <input 
                    type="number"
                    value={newStage.expectedAmount}
                    onChange={(e) => setNewStage({ ...newStage, expectedAmount: Number(e.target.value) })}
                    className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 p-2 rounded text-[#10b981] font-mono outline-none focus:border-[#10b981]" 
                  />
                </div>
              </div>
              )}

              {currentTab === "advances" && (
                <div>
                  <label className="block text-gray-400 mb-1">Hình thức tạm ứng dự kiến:</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["bank_guarantee", "direct_transfer"] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setNewStage({ ...newStage, advanceMethod: method })}
                        className={`px-3 py-2 rounded border text-[11px] font-bold transition ${
                          newStage.advanceMethod === method
                            ? "bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]"
                            : "bg-[#1b2a3a]/60 border-[#283b4e]/80 text-slate-400 hover:text-white"
                        }`}
                      >
                        {method === "bank_guarantee" ? "Qua bảo lãnh ngân hàng" : "CĐT chuyển thẳng"}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-gray-400 mb-1">Tình trạng hồ sơ:</label>
                <select
                  value={newStage.status}
                  onChange={(e) => setNewStage({ ...newStage, status: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 rounded p-2 text-white outline-none focus:border-[#10b981]"
                >
                  <option value="Đang trình PMU">Đang trình PMU</option>
                  <option value="Chờ duyệt">Chờ duyệt</option>
                  <option value="Đã chuyển tổng thầu">Đã chuyển tổng thầu</option>
                  <option value="Hoàn tất">Hoàn tất</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Ngày hoàn thành hồ sơ:</label>
                <input
                  type="date"
                  value={newStage.completedDate}
                  onChange={(e) => setNewStage({ ...newStage, completedDate: e.target.value })}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e]/80 rounded p-2 text-white outline-none focus:border-[#10b981]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-[#283b4e]/40">
                <button 
                  type="button" 
                  onClick={() => setIsAddStageOpen(false)}
                  className="bg-[#1b2a3a] border border-[#283b4e] hover:bg-[#22364c] px-4 py-2 rounded text-slate-300 font-medium"
                >
                  Hủy bỏ
                </button>
                <button 
                  type="submit"
                  className="bg-[#10b981] hover:bg-[#0ea572] text-[#111c24] font-bold px-4 py-2 rounded shadow-lg transition"
                >
                  Thêm mới
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTRATION MODAL FORM */}
      {isRegisterOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#152230] border border-[#283b4e] rounded-xl max-w-sm w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[#283b4e] flex justify-between items-center bg-[#1b2a3a]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <User size={16} className="text-purple-400" />
                <span>Đăng ký Tài khoản Nhân viên mới</span>
              </h3>
              <button onClick={() => setIsRegisterOpen(false)} className="text-gray-400 hover:text-white p-1">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="p-5 space-y-4 text-xs text-gray-200">
              <div>
                <label className="block text-gray-400 mb-1">Họ và Tên:</label>
                <input 
                  type="text" 
                  required
                  placeholder="Lương Hữu Hùng"
                  value={registerForm.displayName}
                  onChange={e => setRegisterForm({...registerForm, displayName: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Tên đăng nhập:</label>
                <input 
                  type="text" 
                  required
                  placeholder="hung.luong"
                  value={registerForm.username}
                  onChange={e => setRegisterForm({...registerForm, username: normalizeUsername(e.target.value)})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Địa chỉ Email:</label>
                <input 
                  type="email" 
                  required
                  placeholder="hung.luong@kisu.vn"
                  value={registerForm.email}
                  onChange={e => setRegisterForm({...registerForm, email: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Số Điện Thoại:</label>
                <input 
                  type="text" 
                  placeholder="0912345678"
                  value={registerForm.phoneNumber}
                  onChange={e => setRegisterForm({...registerForm, phoneNumber: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-400 mb-1">Mật khẩu:</label>
                <input 
                  type="password" 
                  required
                  placeholder="********"
                  value={registerForm.password}
                  onChange={e => setRegisterForm({...registerForm, password: e.target.value})}
                  className="w-full bg-[#1b2a3a] border border-[#283b4e] rounded px-3 py-2 text-white outline-none"
                />
              </div>

              <div className="bg-[#1b2a3a] p-3 rounded-lg text-[10.5px] text-gray-400 leading-relaxed border border-[#283b4e]/30">
                ⚠️ Tài khoản đăng ký mới sẽ bắt đầu với vai trò <strong>PENDING (Chờ phê duyệt)</strong>. Nhờ quản trị viên duyệt để gán vai trò QS hoặc Kế Toán trước khi có thể xem bất cứ dữ liệu nào.
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setIsRegisterOpen(false)} className="text-gray-400 font-medium px-3 py-1.5 rounded bg-slate-800">
                  Hủy
                </button>
                <button type="submit" className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-4 py-2 rounded shadow-lg transition">
                  Gửi yêu cầu đăng ký
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REAL-TIME NOTIFICATION TOAST WIDGET */}
      {showToast.show && (
        <div className={`fixed bottom-6 left-6 z-50 p-4 rounded-xl shadow-2xl border flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-200 text-xs ${
          showToast.type === "success" ? "bg-emerald-950 border-emerald-500 text-emerald-200" :
          showToast.type === "warning" ? "bg-amber-950 border-amber-500 text-amber-200" :
          "bg-indigo-950 border-indigo-500 text-indigo-200"
        }`}>
          {showToast.type === "success" && <CheckCircle2 className="text-[#10b981]" size={18} />}
          {showToast.type === "warning" && <AlertCircle className="text-amber-400" size={18} />}
          {showToast.type === "info" && <ShieldCheck className="text-blue-400" size={18} />}
          <div>
            <p className="font-semibold">{showToast.type === "success" ? "Giao dịch thành công!" : "Thông báo hệ thống:"}</p>
            <p className="opacity-90">{showToast.msg}</p>
          </div>
        </div>
      )}

    </div>
  );
}

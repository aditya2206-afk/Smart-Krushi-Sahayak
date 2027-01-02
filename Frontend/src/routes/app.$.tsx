import { createFileRoute, Navigate } from "@tanstack/react-router";
import { AppShell } from "@/components/skl/AppShell";
import { useStore } from "@/lib/skl/store";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RefreshCw } from "lucide-react";
import type { Role } from "@/lib/skl/data";

import { FarmerDashboard } from "@/pages/farmer/Dashboard";
import { AskQuestionPage } from "@/pages/farmer/Ask";
import { CropHelpPage, type CropHelpTab } from "@/pages/farmer/CropHelp";
import { MyQuestionsPage } from "@/pages/farmer/Questions";
import { MyCropsPage } from "@/pages/farmer/Crops";
import { MandiPricesPage } from "@/pages/farmer/Mandi";
import { SchemesPage, ServicesPage } from "@/pages/farmer/Schemes";
import { ChatPage } from "@/pages/Chat";
import {
  FertilizersPage,
  LibraryPage,
  NotificationsPage,
  PesticidesPage,
  SettingsPage,
  WeatherPage,
} from "@/pages/shared";
import { ProfilePage } from "@/pages/ProfilePage";
import { MarketplaceChatPage } from "@/pages/MarketplaceChat";
import {
  DiseasesPage,
  OfficerCropsPage,
  OfficerDashboard,
  OfficerFarmersPage,
  OfficerQueriesPage,
  OfficerReportsPage,
} from "@/pages/officer";
import { OfficerCertificationsPage } from "@/pages/officer/Certifications";
import { OfficerVerificationStatusPage } from "@/pages/officer/VerificationStatus";
import { AdminOfficersPage, OfficerDetailPage } from "@/pages/admin/Officers";
import { AdminOfficerVerificationPage } from "@/pages/admin/OfficerVerification";
import { AdminOfficerDetailPage } from "@/pages/admin/OfficerVerificationDetail";
import { AdminRealUsersPage } from "@/pages/admin/AdminRealUsers";
import { AdminRealProductsPage } from "@/pages/admin/AdminRealProducts";
import { AdminRealOrdersPage } from "@/pages/admin/AdminRealOrders";
import { AdminRealQueriesPage } from "@/pages/admin/AdminRealQueries";
import {
  AddProductPage,
  EarningsPage,
  InventoryPage,
  MarketPricesPage,
  MyBuyersPage,
  ProduceDashboard,
  ProduceOrdersPage,
  ReviewsPage,
} from "@/pages/produce";
import {
  BuyerDashboard,
  BuyerSellerDetail,
  BuyerSellersPage,
  BuyerMarketPricesPage,
  BuyerMarketplace,
  BuyerMessagesPage,
  BuyerOrdersPage,
  BuyerProductDetail,
  SavedProductsPage,
} from "@/pages/buyer";
import {
  AdminActivityPage,
  AdminContentPage,
  AdminDashboard,
  AdminOrdersPage,
  AdminProductsPage,
  AdminQueriesPage,
  AdminReportsPage,
  AdminSchemesPage,
  AdminServicesPage,
  AdminUsersPage,
  ApprovalsPage,
} from "@/pages/admin";
import { t } from "@/lib/skl/i18n";

export const Route = createFileRoute("/app/$")({
  head: () => ({
    meta: [
      { title: "Dashboard — Smart Krushi Sahayak" },
      {
        name: "description",
        content:
          "Farmer, Krushi Adhikari, seller and admin dashboards for crop consultation, marketplace orders and schemes.",
      },
      { property: "og:title", content: "Dashboard — Smart Krushi Sahayak" },
      {
        property: "og:description",
        content:
          "Manage crop queries, expert advice, marketplace orders and government schemes in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (
    search: Record<string, unknown>,
  ): { filter?: string; use?: string; tab?: string } => ({
    ...(typeof search["filter"] === "string" ? { filter: search["filter"] } : {}),
    ...(typeof search["use"] === "string" ? { use: search["use"] } : {}),
    ...(typeof search["tab"] === "string" ? { tab: search["tab"] } : {}),
  }),
  component: AppSplat,
});

function AppSplat() {
  const { _splat } = Route.useParams();
  const search = Route.useSearch();
  const { tab } = search;
  const { role, authUser, authChecked, authStatus, refreshSession } = useStore();
  const path = (_splat ?? "").replace(/^\/+|\/+$/g, "");

  if (!authChecked || authStatus === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <span className="size-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">{t("Loading your dashboard...")}</p>
        </div>
      </div>
    );
  }

  if (authStatus === "error") {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-4">
        <Card className="w-full max-w-md gap-4 p-6">
          <p role="alert" className="text-sm text-destructive">
            {t("Unable to verify your session. Check your connection and try again.")}
          </p>
          <Button
            className="w-fit"
            variant="outline"
            onClick={() => void refreshSession()}
          >
            <RefreshCw className="mr-2 size-4" />
            {t("Retry")}
          </Button>
        </Card>
      </div>
    );
  }

  // No valid backend session: token missing/invalid/expired was cleared by verify.
  if (authStatus === "unauthenticated" || !role || !authUser) {
    return <Navigate to="/login" />;
  }

  const [seg = role, page = "dashboard", sub] = path.split("/");
  // Role-based frontend routing: a user may only open their own role's section.
  if (seg !== role) {
    return <Navigate to="/app/$" params={{ _splat: `${role}/dashboard` }} />;
  }
  // Backend is authoritative, but mirror the gate on the frontend so an
  // unverified officer can ONLY open verification / documents / profile / settings.
  if (role === "officer") {
    const vs = authUser.verificationStatus;
    const locked = vs !== undefined && vs !== "VERIFIED";
    const allowedWhileLocked =
      page === "verification-status" ||
      page === "certifications" ||
      page === "profile" ||
      page === "settings";
    if (locked && !allowedWhileLocked) {
      return <Navigate to="/app/$" params={{ _splat: "officer/verification-status" }} />;
    }
  }
  if (role === "seller" && page === "inventory") {
    return (
      <Navigate
        to="/app/$"
        params={{ _splat: "seller/listings" }}
        search={search.filter ? { filter: search.filter } : {}}
        replace
      />
    );
  }
  if (role === "seller" && page === "enquiries") {
    return (
      <Navigate
        to="/app/$"
        params={{ _splat: "seller/chat" }}
        replace
      />
    );
  }
  const activeRole = role as Role;
  // The combined Crop Help page keeps its selected view in the ?tab= search param.
  const cropHelpTab: CropHelpTab = tab === "diagnose" ? "diagnose" : "ask";

  return <AppShell>{renderPage(activeRole, page, sub, cropHelpTab)}</AppShell>;
}

function renderPage(role: Role, page: string, sub?: string, cropHelpTab: CropHelpTab = "ask") {
  if (page === "notifications") return <NotificationsPage role={role} />;
  if (page === "settings") return <SettingsPage />;
  if (page === "profile") return <ProfilePage role={role} />;
  if (page === "library") return <LibraryPage />;
  if (page === "weather") return <WeatherPage />;
  if (page === "pesticides") return <PesticidesPage />;
  if (page === "fertilizers") return <FertilizersPage />;

  if (role === "farmer") {
    switch (page) {
      // Backward compatibility: the separate Ask Question and Diagnose Crop
      // pages are combined into the Crop Help page.
      case "ask":
        return (
          <Navigate
            to="/app/$"
            params={{ _splat: "farmer/crop-help" }}
            search={{ tab: "ask" }}
            replace
          />
        );
      case "diagnose":
        return (
          <Navigate
            to="/app/$"
            params={{ _splat: "farmer/crop-help" }}
            search={{ tab: "diagnose" }}
            replace
          />
        );
      case "crop-help":
        return <CropHelpPage initialTab={cropHelpTab} />;
      case "questions":
        return <MyQuestionsPage />;
      case "chat":
        return <ChatPage as="farmer" />;
      case "diagnose":
        // Legacy Diagnose Crop URL — redirect to the unified Ask Question page.
        return <AskQuestionPage />;
      case "crops":
        return <MyCropsPage />;
      case "mandi-prices":
        return <MandiPricesPage />;
      case "schemes":
        return <SchemesPage />;
      case "services":
        return <ServicesPage />;
      default:
        return <FarmerDashboard />;
    }
  }

  if (role === "seller") {
    switch (page) {
      case "add-product":
        return <AddProductPage />;
      case "listings":
        return <InventoryPage />;
      case "chat":
        return <MarketplaceChatPage as="seller" />;
      case "orders":
        return <ProduceOrdersPage />;
      case "buyers":
        return <MyBuyersPage />;
      case "analytics":
        return <EarningsPage />;
      case "reviews":
        return <ReviewsPage />;
      case "market-prices":
        return <MarketPricesPage />;
      default:
        return <ProduceDashboard />;
    }
  }

  if (role === "buyer") {
    switch (page) {
      case "marketplace":
        return sub ? <BuyerProductDetail productId={sub} /> : <BuyerMarketplace />;
      case "market-prices":
        return <BuyerMarketPricesPage />;
      case "orders":
        return sub ? <BuyerOrdersPage orderId={sub} /> : <BuyerOrdersPage />;
      case "saved":
        return <SavedProductsPage />;
      case "sellers":
        return sub ? <BuyerSellerDetail sellerId={sub} /> : <BuyerSellersPage />;
      case "messages":
        return <BuyerMessagesPage />;
      case "chat": {
        const startProductId = sub ? Number(sub) : undefined;
        return startProductId ? (
          <MarketplaceChatPage as="buyer" startProductId={startProductId} />
        ) : (
          <MarketplaceChatPage as="buyer" />
        );
      }
      default:
        return <BuyerDashboard />;
    }
  }

  if (role === "officer") {
    switch (page) {
      case "verification-status":
        return <OfficerVerificationStatusPage />;
      case "certifications":
        return <OfficerCertificationsPage />;
      case "queries":
        return <OfficerQueriesPage />;
      case "pending":
        return <OfficerQueriesPage initialStatus="Pending" />;
      case "assigned":
        return <OfficerQueriesPage mine />;
      case "chat":
        return <ChatPage as="officer" />;
      case "crops":
        return <OfficerCropsPage />;
      case "diseases":
        return <DiseasesPage />;
      case "reports":
        return <OfficerReportsPage />;
      case "farmers":
        return <OfficerFarmersPage />;
      default:
        return <OfficerDashboard />;
    }
  }

  switch (page) {
    case "users":
      return <AdminRealUsersPage />;
    case "farmers":
      return <AdminRealUsersPage presetRole="FARMER" />;
    case "sellers":
      return <AdminRealUsersPage presetRole="SELLER" />;
    case "officers":
      // Real backend-backed verification review. Legacy mock prototype
      // (Officers.tsx) is kept for reference but no longer routed.
      void AdminOfficersPage;
      void OfficerDetailPage;
      return sub ? <AdminOfficerDetailPage officerId={sub} /> : <AdminOfficerVerificationPage />;
    case "buyers":
      return <AdminRealUsersPage presetRole="BUYER" />;
    case "approvals":
      return <ApprovalsPage />;
    case "queries":
      return <AdminRealQueriesPage />;
    case "products":
      return <AdminRealProductsPage />;
    case "orders":
      return <AdminRealOrdersPage />;
    case "schemes":
      return <AdminSchemesPage />;
    case "services":
      return <AdminServicesPage />;
    case "content":
      return <AdminContentPage />;
    case "reports":
      return <AdminReportsPage />;
    case "activity":
      return <AdminActivityPage />;
    default:
      return <AdminDashboard />;
  }
}

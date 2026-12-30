<?php

use App\Http\Controllers\Api\V1\ActiviteController;
use App\Http\Controllers\Api\V1\AuditController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CategorieTransactionController;
use App\Http\Controllers\Api\V1\ComptabiliteController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\EcheanceVersementController;
use App\Http\Controllers\Api\V1\GraphiqueController;
use App\Http\Controllers\Api\V1\InventaireController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ParametreController;
use App\Http\Controllers\Api\V1\PermissionController;
use App\Http\Controllers\Api\V1\PlateformeController;
use App\Http\Controllers\Api\V1\PushDeviceController;
use App\Http\Controllers\Api\V1\RapportController;
use App\Http\Controllers\Api\V1\ReferenceController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\TransactionController;
use App\Http\Controllers\Api\V1\TypeActiviteController;
use App\Http\Controllers\Api\V1\UtilisateurController;
use App\Models\ArticleInventaire;
use App\Models\Transaction;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('connexion', [AuthController::class, 'connexion'])->middleware('throttle:5,1');
    Route::get('storage/logos/{plateforme}/{filename}', [PlateformeController::class, 'afficherLogo'])
        ->where(['plateforme' => '[0-9]+', 'filename' => '[A-Za-z0-9][A-Za-z0-9._-]*']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('moi', [AuthController::class, 'moi']);
        Route::put('moi', [AuthController::class, 'modifierProfil']);
        Route::post('deconnexion', [AuthController::class, 'deconnexion']);
        Route::get('synthese-connexion', [\App\Http\Controllers\Api\V1\SyntheseConnexionController::class, 'index'])
            ->middleware('permission:any|voir-tableau-de-bord|voir-activites|gerer-les-activites|voir-audit|voir-parametres|gerer-les-parametres|voir-plateformes|gerer-les-plateformes');

        Route::get('references', [ReferenceController::class, 'index'])
            ->middleware('permission:any|voir-tableau-de-bord|voir-graphiques|voir-activites|gerer-les-activites|voir-transactions|saisir-des-transactions|gerer-les-transactions|valider-des-transactions|voir-echeances|gerer-les-echeances|voir-inventaire|gerer-l-inventaire|voir-rapports|figer-les-rapports|voir-types-activites|gerer-les-types-d-activites|voir-categories-transactions|gerer-les-categories-transactions|voir-utilisateurs|gerer-les-utilisateurs|gerer-les-roles-et-permissions|voir-plateformes|gerer-les-plateformes|voir-notifications|voir-audit|voir-parametres|gerer-les-parametres|voir-plan-comptable|gerer-plan-comptable|voir-budgets|gerer-budgets|voir-rapports-financiers');
        Route::get('tableau-bord', [DashboardController::class, 'index'])->middleware('permission:voir-tableau-de-bord');
        Route::get('graphiques/types', [GraphiqueController::class, 'types'])->middleware('permission:voir-graphiques');
        Route::get('graphiques/vue-ensemble', [GraphiqueController::class, 'vueEnsemble'])->middleware('permission:voir-graphiques');
        Route::get('graphiques', [GraphiqueController::class, 'show'])->middleware('permission:voir-graphiques');

        Route::get('types-activites', [TypeActiviteController::class, 'index'])->middleware('permission:voir-types-activites|gerer-les-types-d-activites');
        Route::post('types-activites', [TypeActiviteController::class, 'store'])->middleware('permission:gerer-les-types-d-activites');
        Route::put('types-activites/{typeActivite}', [TypeActiviteController::class, 'update'])->middleware('permission:gerer-les-types-d-activites');
        Route::delete('types-activites/{typeActivite}', [TypeActiviteController::class, 'destroy'])->middleware('permission:gerer-les-types-d-activites');

        Route::get('activites', [ActiviteController::class, 'index'])->middleware('permission:voir-activites|gerer-les-activites');
        Route::post('activites', [ActiviteController::class, 'store'])->middleware('permission:gerer-les-activites');
        Route::get('activites/{activite}', [ActiviteController::class, 'show'])->middleware('permission:voir-activites|gerer-les-activites');
        Route::put('activites/{activite}', [ActiviteController::class, 'update'])->middleware('permission:gerer-les-activites');
        Route::patch('activites/{activite}', [ActiviteController::class, 'update'])->middleware('permission:gerer-les-activites');
        Route::delete('activites/{activite}', [ActiviteController::class, 'destroy'])->middleware('permission:gerer-les-activites');

        Route::get('transactions', [TransactionController::class, 'index'])->middleware('permission:voir-transactions|saisir-des-transactions|valider-des-transactions|gerer-les-transactions');
        Route::post('transactions', [TransactionController::class, 'store'])->middleware('permission:saisir-des-transactions');
        Route::put('transactions/{transaction}', [TransactionController::class, 'update'])->middleware('permission:gerer-les-transactions');
        Route::patch('transactions/{transaction}/validation', [TransactionController::class, 'valider'])->middleware('permission:valider-des-transactions');
        Route::delete('transactions/{transaction}', [TransactionController::class, 'destroy'])->middleware('permission:gerer-les-transactions');

        Route::get('echeances-versements', [EcheanceVersementController::class, 'index'])->middleware('permission:voir-echeances|gerer-les-echeances');
        Route::post('echeances-versements/generer', [EcheanceVersementController::class, 'generer'])->middleware('permission:gerer-les-echeances');

        Route::get('inventaire', [InventaireController::class, 'index'])->middleware('permission:voir-inventaire|gerer-l-inventaire');
        Route::post('inventaire', [InventaireController::class, 'store'])->middleware('permission:gerer-l-inventaire');
        Route::put('inventaire/{article}', [InventaireController::class, 'update'])->middleware('permission:gerer-l-inventaire');
        Route::delete('inventaire/{article}', [InventaireController::class, 'destroy'])->middleware('permission:gerer-l-inventaire');
        Route::post('inventaire/{article}/mouvements', [InventaireController::class, 'mouvement'])->middleware('permission:gerer-l-inventaire');
        Route::get('inventaire/{article}/mouvements', [InventaireController::class, 'mouvements'])->middleware('permission:voir-inventaire|gerer-l-inventaire');

        Route::get('rapports/bilan', [RapportController::class, 'bilan'])->middleware('permission:voir-rapports');
        Route::get('rapports/instantanes', [RapportController::class, 'instantanes'])->middleware('permission:voir-rapports');
        Route::post('rapports/figer', [RapportController::class, 'figer'])->middleware('permission:figer-les-rapports');

        Route::get('comptabilite/plan', [ComptabiliteController::class, 'plan'])->middleware('permission:voir-plan-comptable|gerer-plan-comptable');
        Route::post('comptabilite/plan', [ComptabiliteController::class, 'creerCompte'])->middleware('permission:gerer-plan-comptable');
        Route::put('comptabilite/plan/{compte}', [ComptabiliteController::class, 'modifierCompte'])->middleware('permission:gerer-plan-comptable');
        Route::delete('comptabilite/plan/{compte}', [ComptabiliteController::class, 'supprimerCompte'])->middleware('permission:gerer-plan-comptable');
        Route::get('comptabilite/budgets', [ComptabiliteController::class, 'budgets'])->middleware('permission:voir-budgets|gerer-budgets');
        Route::post('comptabilite/budgets', [ComptabiliteController::class, 'creerBudget'])->middleware('permission:gerer-budgets');
        Route::put('comptabilite/budgets/{budget}', [ComptabiliteController::class, 'modifierBudget'])->middleware('permission:gerer-budgets');
        Route::delete('comptabilite/budgets/{budget}', [ComptabiliteController::class, 'supprimerBudget'])->middleware('permission:gerer-budgets');
        Route::get('comptabilite/rapports', [ComptabiliteController::class, 'rapport'])->middleware('permission:voir-rapports-financiers');

        Route::get('plateformes', [PlateformeController::class, 'index'])->middleware('permission:voir-plateformes|gerer-les-plateformes');
        Route::get('plateformes/{plateforme}', [PlateformeController::class, 'show'])->middleware('permission:voir-plateformes|gerer-les-plateformes');
        Route::post('plateformes', [PlateformeController::class, 'store'])->middleware('permission:gerer-les-plateformes');
        Route::put('plateformes/{plateforme}', [PlateformeController::class, 'update'])->middleware('permission:gerer-les-plateformes');
        Route::patch('plateformes/{plateforme}', [PlateformeController::class, 'update'])->middleware('permission:gerer-les-plateformes');
        Route::post('plateformes/{plateforme}/logo', [PlateformeController::class, 'enregistrerLogo'])->middleware('permission:gerer-les-plateformes');
        Route::delete('plateformes/{plateforme}/logo', [PlateformeController::class, 'supprimerLogo'])->middleware('permission:gerer-les-plateformes');
        Route::delete('plateformes/{plateforme}', [PlateformeController::class, 'destroy'])->middleware('permission:gerer-les-plateformes');
        Route::patch('plateformes/{plateforme}/statut', [PlateformeController::class, 'changerStatut'])->middleware('permission:gerer-les-plateformes');

        Route::get('categories-transactions', [CategorieTransactionController::class, 'index'])->middleware('permission:voir-categories-transactions|gerer-les-categories-transactions');
        Route::post('categories-transactions', [CategorieTransactionController::class, 'store'])->middleware('permission:gerer-les-categories-transactions');
        Route::put('categories-transactions/{categories_transaction}', [CategorieTransactionController::class, 'update'])->middleware('permission:gerer-les-categories-transactions');
        Route::patch('categories-transactions/{categories_transaction}', [CategorieTransactionController::class, 'update'])->middleware('permission:gerer-les-categories-transactions');
        Route::delete('categories-transactions/{categories_transaction}', [CategorieTransactionController::class, 'destroy'])->middleware('permission:gerer-les-categories-transactions');

        Route::get('utilisateurs', [UtilisateurController::class, 'index'])->middleware('permission:voir-utilisateurs|gerer-les-utilisateurs');
        Route::post('utilisateurs', [UtilisateurController::class, 'store'])->middleware('permission:gerer-les-utilisateurs');
        Route::put('utilisateurs/{utilisateur}', [UtilisateurController::class, 'update'])->middleware('permission:gerer-les-utilisateurs');
        Route::patch('utilisateurs/{utilisateur}', [UtilisateurController::class, 'update'])->middleware('permission:gerer-les-utilisateurs');
        Route::delete('utilisateurs/{utilisateur}', [UtilisateurController::class, 'destroy'])->middleware('permission:gerer-les-utilisateurs');

        Route::get('roles', [RoleController::class, 'index'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::post('roles', [RoleController::class, 'store'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::put('roles/{role}', [RoleController::class, 'update'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::patch('roles/{role}', [RoleController::class, 'update'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::delete('roles/{role}', [RoleController::class, 'destroy'])->middleware('permission:gerer-les-roles-et-permissions');

        Route::get('permissions', [PermissionController::class, 'index'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::post('permissions', [PermissionController::class, 'store'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::put('permissions/{permission}', [PermissionController::class, 'update'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::patch('permissions/{permission}', [PermissionController::class, 'update'])->middleware('permission:gerer-les-roles-et-permissions');
        Route::delete('permissions/{permission}', [PermissionController::class, 'destroy'])->middleware('permission:gerer-les-roles-et-permissions');

        Route::get('notifications', [NotificationController::class, 'index'])->middleware('permission:voir-notifications');
        Route::patch('notifications/{notification}/lue', [NotificationController::class, 'marquerLue'])->middleware('permission:voir-notifications');
        Route::post('notifications/push-device', [PushDeviceController::class, 'store'])->middleware('permission:voir-notifications');
        Route::delete('notifications/push-device', [PushDeviceController::class, 'destroy'])->middleware('permission:voir-notifications');
        Route::get('audit', [AuditController::class, 'index'])->middleware('permission:voir-audit');
        Route::get('parametres', [ParametreController::class, 'index'])->middleware('permission:voir-parametres|gerer-les-parametres');
        Route::put('parametres', [ParametreController::class, 'update'])->middleware('permission:gerer-les-parametres');

        Route::bind('article', fn (string $value) => ArticleInventaire::findOrFail($value));
        Route::bind('transaction', fn (string $value) => Transaction::findOrFail($value));
    });
});

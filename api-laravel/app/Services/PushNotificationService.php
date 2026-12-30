<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PushDevice;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class PushNotificationService
{
    public function envoyerAlertesEnAttente(): int
    {
        $envoyees = 0;

        Notification::whereNull('push_envoye_le')
            ->whereNotNull('plateforme_id')
            ->whereIn('type_notification', ['retard', 'stock', 'alerte'])
            ->orderBy('id')
            ->chunkById(100, function ($notifications) use (&$envoyees) {
                foreach ($notifications as $notification) {
                    $devices = PushDevice::whereHas('utilisateur', function ($users) use ($notification) {
                        $users->where('statut', 'actif')
                            ->where('plateforme_id', $notification->plateforme_id)
                            ->whereHas('role.permissions', fn ($permissions) => $permissions->where('slug', 'voir-notifications'));
                        if ($notification->utilisateur_id) {
                            $users->where('id', $notification->utilisateur_id);
                        }
                    })->get();

                    if ($devices->isEmpty()) {
                        continue;
                    }

                    $allDelivered = true;
                    foreach ($devices->chunk(100) as $batch) {
                        $messages = $batch->map(fn (PushDevice $device) => [
                            'to' => $device->expo_push_token,
                            'title' => $notification->titre,
                            'body' => $notification->message,
                            'data' => ['notificationId' => $notification->id, 'type' => $notification->type_notification],
                            'sound' => 'default',
                            'priority' => 'high',
                        ])->values()->all();

                        try {
                            $request = Http::acceptJson()->asJson()->timeout(15);
                            $accessToken = config('services.expo_push.access_token');
                            if ($accessToken) {
                                $request->withToken($accessToken);
                            }
                            $response = $request->post('https://exp.host/--/api/v2/push/send', $messages);

                            $tickets = $response->json('data', []);
                            if (! $response->successful() || ! is_array($tickets) || count($tickets) !== count($batch)) {
                                $allDelivered = false;
                                Log::warning('Expo Push n’a pas confirmé le lot de notifications.', [
                                    'notification_id' => $notification->id,
                                    'http_status' => $response->status(),
                                ]);
                                continue;
                            }

                            foreach ($batch->values() as $index => $device) {
                                $ticket = $tickets[$index] ?? [];
                                if (($ticket['status'] ?? null) === 'ok') {
                                    continue;
                                }

                                if (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered') {
                                    $device->delete();
                                } else {
                                    $allDelivered = false;
                                }
                            }
                        } catch (\Throwable $exception) {
                            $allDelivered = false;
                            Log::warning('Échec de l’envoi Expo Push.', [
                                'notification_id' => $notification->id,
                                'error' => $exception->getMessage(),
                            ]);
                        }
                    }

                    if ($allDelivered) {
                        $notification->update(['push_envoye_le' => now()]);
                        $envoyees++;
                    }
                }
            });

        return $envoyees;
    }
}

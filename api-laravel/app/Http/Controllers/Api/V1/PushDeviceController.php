<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\PushDevice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PushDeviceController extends ApiController
{
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'expo_push_token' => ['required', 'string', 'max:180', 'regex:/^(Expo|Exponent)PushToken\\[[^\\]]+\\]$/'],
            'plateforme' => ['required', Rule::in(['ios', 'android'])],
        ]);

        PushDevice::updateOrCreate(
            ['expo_push_token' => $data['expo_push_token']],
            [
                'utilisateur_id' => $request->user()->id,
                'plateforme' => $data['plateforme'],
                'dernier_enregistrement_le' => now(),
            ],
        );

        return $this->ok([], 'Notifications push activées sur cet appareil.');
    }

    public function destroy(Request $request): JsonResponse
    {
        $data = $request->validate([
            'expo_push_token' => ['required', 'string', 'max:180'],
        ]);

        PushDevice::where('utilisateur_id', $request->user()->id)
            ->where('expo_push_token', $data['expo_push_token'])
            ->delete();

        return $this->ok([], 'Notifications push désactivées sur cet appareil.');
    }
}

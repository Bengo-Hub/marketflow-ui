"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { brandImagesKey } from "@/components/media/brand-images-panel";
import { brandImagesApi } from "@/lib/api/brand-images";
import { videoPrefillFor } from "@/lib/studio/prompt-prefill";
import { planIsPresenter } from "@/lib/studio/brief-choices";
import { SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import { FeatureLock, useFeature } from "@bengo-hub/shared-ui-lib/subscription";
import { BuyCreditsBadge, useAiCreditsOut } from "@/components/billing/buy-credits-badge";
import { BrandImagesRequired } from "@/components/media/brand-images-required";
import { FacePicker } from "@/components/studio/face-picker";
import { TacticsRemixFields, type TacticsRemixValue } from "@/components/studio/tactics-remix-fields";
import { AssetPicker, useAssetPicker } from "@/components/studio/asset-picker";
import { UploadedVideoPicker } from "@/components/studio/uploaded-video-picker";
import { PoolStylePicker } from "@/components/studio/pool-style-picker";
import { initialPoolRemix } from "@/lib/api/asset-candidates";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, Field, GlassPanel } from "@/components/ui-kit";
import { useAdTemplates, useCreateVideoAd, useVideoDefaults, useVoices } from "@/hooks/use-video-ads";
import { FORMATS, type CreativeBrief, type PosterFormat } from "@/lib/api/creative";
import { AUDIO_MODES, MUSIC_MOODS, VIDEO_KIND_FEATURE, VIDEO_KINDS, accentsOf, deliveryOptions, templateKind, templatesFor, voicesFor, type AudioMode, type Delivery, type MusicMood, type TransitionSound, type VideoKind } from "@/lib/api/video-ads";
import { showNewDraft } from "@/lib/studio/show-new-draft";

const LENGTHS = [15, 30, 45, 60] as const;
const MAX_PHOTOS = 8;
const MAX_CLIPS = 4;

/**
 * Starts a video ad: the script is written first (1 credit) and waits for the owner's
 * edits. Nothing else is paid until the owner presses Render on the script.
 */
export function VideoAdForm({ brief }: { brief: CreativeBrief }) {
  const create = useCreateVideoAd(brief.id);
  const voices = useVoices();
  const adTemplates = useAdTemplates();
  // null until the owner changes them: then the business's defaults apply (GET /creative/video-defaults).
  const [movesSet, setMoves] = useState<TacticsRemixValue | null>(null);
  // Pictures are gathered and the best few ticked for the owner (asset-picker.tsx): no links to paste.
  const pictures = useAssetPicker(brief.id, MAX_PHOTOS, MAX_CLIPS);
  // A ready style from the resource pool, prelinked when one was made for this product (null: not changed yet).
  const [poolStyle, setPoolStyle] = useState<string | null>(null);
  const styleId = poolStyle ?? initialPoolRemix(pictures.list.data);
  // What the owner's words, or a Team, chat or WhatsApp handoff, already set for this brief (prompt-prefill.ts).
  const [prefill] = useState(() => videoPrefillFor(brief.id, brief.metadata));
  const [approach, setApproach] = useState(prefill.approach ?? "");
  // A presenter ad from the owner's words or the Creative Plan the owner chose (metadata.plan).
  const [kind, setKind] = useState<VideoKind>(prefill.kind ?? (prefill.presenter || planIsPresenter(brief.metadata) ? "presenter" : "template"));
  // Vertical 9:16 is the platform default (owner 2026-11-29: Shorts, Reels and TikTok play it
  // natively); the tenant's own default applies when the owner leaves the size alone.
  const [format, setFormat] = useState<PosterFormat>(prefill.format ?? "1080x1920");
  const [formatChosen, setFormatChosen] = useState(!!prefill.format);
  // Left alone, the size is the business's default (GET /creative/video-defaults), so what is shown is what is made.
  const videoDefaults = useVideoDefaults(brief.objective);
  const [seconds, setSeconds] = useState<number>(prefill.seconds ?? 30);
  const [language, setLanguage] = useState<"en" | "sw" | "mix">(prefill.language ?? (brief.language === "sw" || brief.language === "mix" ? brief.language : "en"));
  const [delivery, setDelivery] = useState<Delivery>(prefill.delivery ?? "ad");
  // Music only is the default (owner, 2026-12-05): the message is on screen, no voice-over is charged.
  const [audioMode, setAudioMode] = useState<AudioMode>("music");
  const [transitionSound, setTransitionSound] = useState<TransitionSound>("auto");
  const [musicMood, setMusicMood] = useState<MusicMood | "">("");
  const [voice, setVoice] = useState("");
  const [voiceGender, setVoiceGender] = useState<"" | "female" | "male">("");
  const [accentSet, setVoiceAccent] = useState<string | null>(null);
  // The brand market's accent and honest tactics for the goal, until the owner changes them.
  const voiceAccent = accentSet ?? videoDefaults.data?.voice_accent ?? "";
  const moves: TacticsRemixValue = movesSet ?? { tactics: videoDefaults.data?.tactics ?? [] };
  const accents = [...(voiceAccent ? [voiceAccent] : []), ...accentsOf(voices.data?.voices ?? []).filter((a) => a.toLowerCase() !== voiceAccent.toLowerCase())];
  const [cta, setCta] = useState("");
  const [actor, setActor] = useState(prefill.actor ?? "");
  const [face, setFace] = useState("");
  const [uploadedClips, setUploadedClips] = useState<string[]>([]);
  // Real scenes from the owner's photos and clips (owner, 2026-12-03); on unless the owner turns it off.
  const [ownerScenes, setOwnerScenes] = useState(true);
  const [music, setMusic] = useState("");
  const [musicLicensed, setMusicLicensed] = useState(false);
  const photoList = pictures.photoUrls;
  const clipList = [...new Set([...uploadedClips, ...pictures.clipUrls])].slice(0, MAX_CLIPS);
  // The business's brand pictures join every video ad on the server (creative.CreateVideoAd), so
  // an offering without photos can still be made from them (owner test 2026-12-03).
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const brandImages = useQuery({ queryKey: brandImagesKey(orgSlug), queryFn: brandImagesApi.list, staleTime: 5 * 60_000 });
  const brandCount = brandImages.data?.images?.length ?? 0;
  const noPictures = photoList.length + clipList.length + brandCount === 0;
  const musicURL = music.trim();
  const musicBlocked = musicURL !== "" && (!musicURL.startsWith("https://") || !musicLicensed);
  const presenter = kind !== "template";
  // The voice choices matter only when someone speaks: a narrator, or a presenter.
  const speaks = audioMode === "music_voice" || presenter;
  const hint = VIDEO_KINDS.find((k) => k.value === kind)?.hint;
  // The api refuses a kind of video the plan leaves out (creative.CheckVideoFeature, 403) and
  // any paid step at 0 AI credits (402): both are shown here before the script is asked for.
  const kindFeature = VIDEO_KIND_FEATURE[kind];
  const kindInPlan = useFeature(kindFeature);
  const credits = useAiCreditsOut();
  const fitting = templatesFor(adTemplates.data?.templates ?? [], kind, delivery);
  // A pick that no longer suits the type or delivery falls back to the writer's choice.
  const chosen = fitting.find((t) => t.key === approach);
  const defaultName = fitting.find((t) => t.key === adTemplates.data?.defaults[templateKind(kind, delivery)])?.name;

  return (
    <GlassPanel title="New video ad">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({
            kind,
            format: formatChosen ? format : undefined,
            seconds,
            language,
            delivery,
            audio_mode: audioMode,
            sound: transitionSound === "off" ? "off" : undefined,
            music_mood: musicMood || undefined,
            voice: speaks && voice ? voice : undefined,
            voice_gender: speaks && !voice && voiceGender ? voiceGender : undefined,
            voice_accent: speaks && !voice && voiceAccent ? voiceAccent : undefined,
            cta: cta.trim() || undefined,
            actor_prompt: presenter && actor.trim() ? actor.trim() : undefined,
            face_id: presenter && face ? face : undefined,
            photo_urls: photoList,
            footage_urls: clipList,
            music_url: musicURL || undefined,
            music_licensed: musicURL ? musicLicensed : undefined,
            approach: chosen?.key,
            tactics: moves.tactics.length > 0 ? moves.tactics : undefined,
            remix: moves.remix,
            owner_scenes: presenter ? undefined : ownerScenes,
            remix_from: !moves.remix && styleId ? styleId : undefined,
          }, { onSuccess: () => showNewDraft() });
        }}
      >
        <Field label="Type" hint={hint}>
          <CapsuleTabs label="Video type" options={VIDEO_KINDS.map((k) => ({ value: k.value, label: k.label }))} value={kind} onChange={setKind} />
        </Field>
        <Field label="Size">
          <CapsuleTabs
            label="Size"
            options={FORMATS.map((f) => ({ value: f.value, label: f.label }))}
            value={formatChosen ? format : (videoDefaults.data?.format ?? format)}
            onChange={(f) => {
              setFormat(f);
              setFormatChosen(true);
            }}
          />
        </Field>
        <Field label="Length">
          <CapsuleTabs
            label="Length"
            options={LENGTHS.map((n) => ({ value: String(n), label: `${n} s` }))}
            value={String(seconds)}
            onChange={(v) => setSeconds(Number(v))}
          />
        </Field>
        <Field label="Language">
          <CapsuleTabs label="Language" options={[{ value: "en" as const, label: "English" }, { value: "sw" as const, label: "Swahili" }, { value: "mix" as const, label: "English + Swahili" }]} value={language} onChange={setLanguage} />
        </Field>
        <Field label="Sound" hint={AUDIO_MODES.find((m) => m.value === audioMode)?.hint}>
          <CapsuleTabs label="Sound" options={AUDIO_MODES.map((m) => ({ value: m.value, label: m.label }))} value={audioMode} onChange={setAudioMode} />
        </Field>
        <Field label="Transition sounds" hint={transitionSound === "off" ? "No whoosh between scenes, no chime on the end card and no opening sting." : "A soft whoosh between scenes and a short chime as the end card comes in."}>
          <CapsuleTabs label="Transition sounds" options={[{ value: "auto" as const, label: "Auto" }, { value: "off" as const, label: "Off" }]} value={transitionSound} onChange={setTransitionSound} />
        </Field>
        <Field label="Music mood" hint={musicMood ? undefined : "Auto follows the feel of the script."}>
          <CapsuleTabs
            label="Music mood"
            options={[{ value: "" as const, label: "Auto" }, ...MUSIC_MOODS.map((m) => ({ value: m, label: m[0].toUpperCase() + m.slice(1) }))]}
            value={musicMood}
            onChange={setMusicMood}
          />
        </Field>
        <Field label="Delivery" hint={speaks ? "How the voice reads: an advert, casual, for kids, a story or an explainer." : "The ad's style and music feel: an advert, casual, for kids, a story or an explainer."}>
          <CapsuleTabs label="Delivery" options={deliveryOptions(voices.data?.deliveries)} value={delivery} onChange={setDelivery} />
        </Field>
        <Field
          label="Approach"
          hint={
            chosen
              ? chosen.when_to_use
              : `Leave on Best fit and the writer picks one from your brief${defaultName ? ` (usually "${defaultName}")` : ""}.` +
                (delivery === "ugc" ? " Casual ads can be read by a man and a woman taking turns." : "")
          }
        >
          <SearchableCombobox
            options={[{ value: "", label: "Best fit for my brief" }, ...fitting.map((t) => ({ value: t.key, label: t.name }))]}
            value={chosen ? approach : ""}
            onChange={(v: string) => setApproach(v)}
            placeholder={adTemplates.isLoading ? "Loading approaches..." : "Best fit for my brief"}
          />
        </Field>
        <TacticsRemixFields value={moves} onChange={setMoves} />
        <PoolStylePicker styles={pictures.list.data?.remixes ?? []} value={styleId} onChange={setPoolStyle} disabled={!!moves.remix} />
        {speaks && (<>
        <Field label="Voice gender" hint="Used when you leave the voice on Best for the delivery.">
          <CapsuleTabs
            label="Voice gender"
            options={[{ value: "" as const, label: "Any" }, { value: "female" as const, label: "Woman" }, { value: "male" as const, label: "Man" }]}
            value={voiceGender}
            onChange={(g) => {
              setVoiceGender(g);
              setVoice("");
            }}
          />
        </Field>
        {accents.length > 0 && (
          <Field label="Accent" hint="Used when you leave the voice on Best for the delivery.">
            <SearchableCombobox
              options={[{ value: "", label: "Any accent" }, ...accents.map((a) => ({ value: a, label: a }))]}
              value={voiceAccent}
              onChange={(a: string) => {
                setVoiceAccent(a);
                setVoice("");
              }}
              placeholder="Any accent"
            />
          </Field>
        )}
        <Field label="Voice" hint="Leave empty to pick the best voice for the delivery.">
          <SearchableCombobox
            options={[
              { value: "", label: "Best for the delivery" },
              ...voicesFor(voices.data?.voices ?? [], voiceGender, voiceAccent).map((v) => ({ value: v.voice_id, label: [v.name, v.accent].filter(Boolean).join(", ") })),
            ]}
            value={voice}
            onChange={(v: string) => setVoice(v)}
            placeholder={voices.isLoading ? "Loading voices..." : "Best for the delivery"}
          />
          {(() => {
            // Hear the chosen voice before making the ad: the provider's own free sample.
            const sample = voices.data?.voices.find((v) => v.voice_id === voice)?.preview_url;
            return sample ? (
              <audio className="mt-2 h-9 w-full" controls preload="none" src={sample} aria-label="Sample of the chosen voice" />
            ) : null;
          })()}
        </Field>
        </>)}
        {presenter && (
          <Field label="Presenter" htmlFor="va-actor" hint="Who talks to camera. The same person appears in every presenter scene of this ad.">
            <Input id="va-actor" value={actor} maxLength={300} placeholder="A warm Kenyan mother in her thirties" onChange={(e) => setActor(e.target.value)} />
          </Field>
        )}
        {presenter && <FacePicker value={face} onChange={setFace} />}
        <Field label="Button words" htmlFor="va-cta" hint="What the end card asks people to do, for example Order on WhatsApp. Leave empty to use your offering's.">
          <Input id="va-cta" value={cta} maxLength={40} placeholder="Order on WhatsApp" onChange={(e) => setCta(e.target.value)} />
        </Field>
        <AssetPicker briefId={brief.id} state={pictures} label="Your pictures" kind="video" />
        {!presenter && (
          <Field
            label="Your photos and clips"
            hint={
              ownerScenes
                ? "Each photo becomes a moving scene with a camera move, your product is placed in fitting settings and each clip is cut to its best moment. Costs a little more; shown in the price before you render. When credits are short, they are shown as they are."
                : "Your photos are shown with a slow zoom and your clips as you shot them. Cheapest."
            }
          >
            <CapsuleTabs
              label="Your photos and clips"
              options={[
                { value: "scenes" as const, label: "Make scenes from them" },
                { value: "as_is" as const, label: "Show them as they are" },
              ]}
              value={ownerScenes ? "scenes" : "as_is"}
              onChange={(v) => setOwnerScenes(v === "scenes")}
            />
          </Field>
        )}
        <UploadedVideoPicker
          use="scene"
          skip={["scene", "remix"]}
          label="Optional: add your other uploaded videos"
          picked={(v) => clipList.includes(v.url)}
          onPick={(v) => clipList.length < MAX_CLIPS && setUploadedClips((c) => [...c, v.url])}
        />
        {uploadedClips.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setUploadedClips([])}>
            Remove the {uploadedClips.length} clip{uploadedClips.length === 1 ? "" : "s"} you added
          </Button>
        )}
        <Field
          label="Music"
          htmlFor="va-music"
          hint="Optional. A link (https) to a track you have the right to use in ads. It plays quietly under the voice."
          error={musicURL && !musicURL.startsWith("https://") ? "Use an https link." : null}
        >
          <Input id="va-music" type="url" inputMode="url" value={music} placeholder="https://..." onChange={(e) => setMusic(e.target.value)} />
        </Field>
        {musicURL !== "" && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <Checkbox checked={musicLicensed} onCheckedChange={(on) => setMusicLicensed(on === true)} aria-label="I have the right to use this music in ads" />
            <span>I have the right to use this music in ads</span>
          </label>
        )}
        <p className="text-sm text-muted-foreground">
          The script is written first for 1 credit. You check and change it, see the price, and only then render.
        </p>
        <BrandImagesRequired error={create.error} />
        {credits.out && <BuyCreditsBadge />}
        {photoList.length + clipList.length === 0 && brandCount > 0 && !pictures.loading && (
          <p className="text-sm text-muted-foreground">No pictures ticked: your {brandCount} brand pictures are used.</p>
        )}
        {pictures.loading && <p className="text-sm text-muted-foreground">Gathering your pictures...</p>}
        {noPictures && !brandImages.isLoading && !pictures.loading && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Tick at least one picture above, upload one from your phone, or add pictures in{" "}
            <a className="underline" href={`/${orgSlug}/settings/marketing-context`}>Brand images</a>, to write the script.
          </p>
        )}
        {musicBlocked && <p className="text-sm text-amber-700 dark:text-amber-400">Confirm you have the right to use the music, or remove it.</p>}
        {kindInPlan ? (
          <Button
            type="submit"
            className="w-full"
            disabled={create.isPending || pictures.loading || noPictures || musicBlocked || credits.out}
          >
            {create.isPending ? "Starting..." : "Write the script"}
          </Button>
        ) : (
          <FeatureLock feature={kindFeature} mode="block">
            <Button type="button" className="w-full" disabled>
              Write the script
            </Button>
          </FeatureLock>
        )}
      </form>
    </GlassPanel>
  );
}

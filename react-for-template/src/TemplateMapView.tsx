import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useObservedMapViewState } from '@mapconductor/js-sdk-react/internal';
import {
    createRandomId,
    MapCameraPosition as MapCameraPositionNS,
    MapViewState,
    type MapCameraPosition,
    type MapViewStateInterface,
    type MapViewStyle,
} from '@mapconductor/js-sdk-core';
import { useMapViewStyle } from '@mapconductor/js-sdk-react/internal';
import { TemplateDesign, TemplateMap, TemplateMapViewHolder, type TemplateMapDesignType } from './TemplateMap';
import { TemplateMapViewController } from './TemplateMapViewController';

// ============================================================================
// G. State サブクラス（実装点 3）
// ============================================================================

/**
 * 実装点 G。**残るのは 3 つだけ。**
 *
 *  - `mapDesignType`（プロバイダ固有の型）
 *  - プロバイダ型のホルダー
 *  - `getMapViewHolder()` の絞り込み
 *
 * カメラの保持・`moveCameraTo` の 2 種・`fitBounds`・`attachController`・
 * `uiSettings`・`id` はコアの `MapViewState` が持つ。
 *
 * ## カメラは地図が報告した値だけ
 *
 * `cameraPosition` はビューが `updateCameraPosition()` で押し込んだ値だけを持つ。
 * `moveCameraTo` は地図へ頼むだけで、要求値を先に書かない（android / iOS と同じ）。
 * 変化は `useObservedMapViewState` が state を持つコンポーネントへ届ける。
 */
export class TemplateViewState extends MapViewState<TemplateMapDesignType> {
    private _mapDesignType: TemplateMapDesignType;

    mapViewHolder: TemplateMapViewHolder | null = null;

    constructor({
        id = createRandomId(),
        mapDesignType = TemplateDesign.Standard,
        cameraPosition = MapCameraPositionNS.Default,
    }: {
        id?: string;
        mapDesignType?: TemplateMapDesignType;
        cameraPosition?: MapCameraPosition;
    } = {}) {
        super({ id, cameraPosition });
        this._mapDesignType = mapDesignType;
    }

    override get mapDesignType(): TemplateMapDesignType {
        return this._mapDesignType;
    }

    override set mapDesignType(value: TemplateMapDesignType) {
        this._mapDesignType = value;
    }
}

export function useTemplateViewState(params: {
    id?: string;
    mapDesignType?: TemplateMapDesignType;
    cameraPosition?: MapCameraPosition;
} = {}): MapViewStateInterface<TemplateMapDesignType> {
    const [state] = useState(() => new TemplateViewState(params));
    useObservedMapViewState(state);
    return state;
}

// ============================================================================
// React の入口
// ============================================================================

/**
 * アプリ開発者が書くのはこれ。実際のドライバーでは `useEffect` の中で
 * SDK の地図を `container` にマウントする。
 *
 * ```tsx
 * <TemplateMapView state={state}>
 *     <Marker position={point} />
 *     <Polygon state={polygonState} />
 * </TemplateMapView>
 * ```
 */
export function TemplateMapView({
    state,
    mapStyle,
    onStyleDiagnostics,
    children,
}: {
    state: MapViewStateInterface<TemplateMapDesignType>;
    /**
     * 実装点。**全プロバイダが同じ名前で受けること。** 何が起きるかはこの
     * バックエンドが宣言した能力で決まる: `VectorStyleSupportKey` も
     * `VectorStyleMutationSupportKey` も宣言していなければ、スタイルは
     * ラスタータイルとして届く。
     *
     * android / iOS では `style`。JS だけ違う理由は `MapViewBaseProps` に。
     */
    mapStyle?: MapViewStyle | null;
    onStyleDiagnostics?: (diagnostics: readonly string[]) => void;
    children?: ReactNode;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const controllerRef = useRef<TemplateMapViewController | null>(null);
    // コントローラができたら再レンダーさせる。スタイルの設置はコントローラが
    // 要るので、ref に入れるだけでは設置の機会が来ない。
    const [controller, setController] = useState<TemplateMapViewController | null>(null);

    // 実装点。1 行で、プロバイダ固有の分岐は無い。
    useMapViewStyle(state, controller, mapStyle, onStyleDiagnostics);

    useEffect(() => {
        // 実際のドライバーはここで `new maplibregl.Map({ container })` する。
        const map = new TemplateMap();
        const controller = new TemplateMapViewController(map);
        controllerRef.current = controller;
        setController(controller);

        const internal = state as unknown as {
            attachController?: (c: TemplateMapViewController) => void;
            serviceRegistry: Parameters<TemplateMapViewController['declareCapabilities']>[0];
            mapViewHolder?: TemplateMapViewHolder | null;
        };
        internal.mapViewHolder = new TemplateMapViewHolder(containerRef.current, map);
        internal.attachController?.(controller);
        controller.declareCapabilities(internal.serviceRegistry);

        return () => {
            controller.destroy();
            controllerRef.current = null;
            setController(null);
        };
    }, [state]);

    return (
        <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
            {children}
        </div>
    );
}

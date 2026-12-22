/**
 * Patches three's shader chunks so built-in materials take part in the pipeline without any per-material wiring:
 *  - opaque alpha = gloss for screen-space reflections (0 unless the material opts in),
 *  - our cascaded sun shadow instead of three's,
 *  - the dynamic light pool,
 *  - forward fog on blended materials only (opaque and sky are fogged in the composite pass).
 * Must be imported before the first material is compiled.
 */
import * as THREE from 'three';
import { AG_COMMON, AG_ENV, AG_SHADOW, AG_SOFT, AG_SUN } from './glsl/common';

const C = THREE.ShaderChunk as unknown as Record<string, string>;

function replaceOnce(src: string, from: string | RegExp, to: string, what: string): string {
  const out = src.replace(from as string, () => to);
  if (out === src) throw new Error(`render: could not patch shader chunk (${what})`);
  return out;
}

let done = false;
export function installChunks() {
  if (done) return; done = true;
  C.ag_common = AG_COMMON;
  C.ag_shadow = AG_SHADOW;
  C.ag_env = AG_ENV;
  C.ag_soft = AG_SOFT;
  C.ag_sun = AG_SUN.replace('#include <ag_common>', AG_COMMON).replace('#include <ag_shadow>', AG_SHADOW);

  // ── alpha convention ──
  C.opaque_fragment = /* glsl */`
#if defined( AG_CAR_RIG ) && defined( STANDARD )
  if ( agRigHero.w > 0.0 ) {
    float agHave = agLuma( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( agLuma( material.diffuseColor ), 0.004 );
    outgoingLight += agCarRig( diffuseColor.rgb, material.clearcoat, metalnessFactor, geometryNormal, geometryClearcoatNormal, geometryViewDir, agWorldPos, agHave, AG_CAR_RIG );
  }
#endif
#ifdef OPAQUE
  #if defined( AG_GLOSS )
    diffuseColor.a = AG_GLOSS;
  #elif defined( AG_SSR ) && defined( STANDARD )
    diffuseColor.a = agRoughToGloss( material.roughness ) * step( material.roughness, max( agMisc.y, 0.05 ) );
  #else
    diffuseColor.a = 0.0;
  #endif
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( min( outgoingLight, vec3( 400.0 ) ), diffuseColor.a );
`;

  // ── fog ──
  C.fog_pars_vertex = '#ifndef AG_NO_FOG\nvarying vec3 vAgFogPos;\n#endif\n';
  C.fog_vertex = '#ifndef AG_NO_FOG\nvAgFogPos = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );\n#endif\n';
  C.fog_pars_fragment = '#ifndef AG_NO_FOG\nvarying vec3 vAgFogPos;\n#endif\n' + AG_COMMON;
  C.fog_fragment = /* glsl */`
#if ! defined( OPAQUE ) && ! defined( AG_NO_FOG )
  #ifdef AG_ADDITIVE
    gl_FragColor.rgb = agApplyFogAdd( gl_FragColor.rgb, vAgFogPos );
  #else
    gl_FragColor.rgb = agApplyFog( gl_FragColor.rgb, vAgFogPos );
  #endif
#endif
`;

  // ── shadows ──
  C.shadowmap_pars_vertex = '';
  C.shadowmap_vertex = '';
  C.shadowmap_pars_fragment = AG_COMMON + AG_SHADOW + /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform highp sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
  float agBuiltinShadow( vec3 p, vec3 n ) {
    float o;
    #if NUM_DIR_LIGHT_SHADOWS > 2
      AG_SUN_SHADOW( directionalShadowMap[ 0 ], directionalShadowMap[ 1 ], directionalShadowMap[ 2 ], p, n, gl_FragCoord.xy, o )
    #elif NUM_DIR_LIGHT_SHADOWS > 1
      AG_SUN_SHADOW( directionalShadowMap[ 0 ], directionalShadowMap[ 1 ], directionalShadowMap[ 1 ], p, n, gl_FragCoord.xy, o )
    #else
      AG_SUN_SHADOW( directionalShadowMap[ 0 ], directionalShadowMap[ 0 ], directionalShadowMap[ 0 ], p, n, gl_FragCoord.xy, o )
    #endif
    return o;
  }
#endif
`;
  C.shadowmask_pars_fragment = /* glsl */`
float getShadowMask() { return 1.0; }
`;

  let L = C.lights_fragment_begin;
  // point and spot lights: no shadow maps in this pipeline
  const a = L.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const b = L.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < 0) throw new Error('render: could not patch lights_fragment_begin');
  L = L.slice(0, a) + /* glsl */`
#if defined( RE_Direct )
  vec3 agWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  vec3 agWorldN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
  #if NUM_DIR_LIGHTS > 0
    DirectionalLight directionalLight;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      #if UNROLLED_LOOP_INDEX == 0 || UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS
        #if UNROLLED_LOOP_INDEX == 0
          directionalLight = DirectionalLight( ( viewMatrix * vec4( agSunDir.xyz, 0.0 ) ).xyz, agSunColor.rgb );
        #else
          directionalLight = directionalLights[ i ];
        #endif
        getDirectionalLightInfo( directionalLight, directLight );
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && UNROLLED_LOOP_INDEX == 0
          if ( receiveShadow ) directLight.color *= agBuiltinShadow( agWorldPos, agWorldN );
        #endif
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      #endif
    }
    #pragma unroll_loop_end
  #endif
  {
    int agN = int( agMisc.x );
    for ( int k = 0; k < AG_LIGHTS; k ++ ) {
      if ( k >= agN ) break;
      vec3 agD;
      vec3 agL = agFxLightAt( k, agWorldPos, agD );
      if ( dot( agL, vec3( 1.0 ) ) > 0.0005 ) {
        directLight.color = agL;
        directLight.direction = normalize( ( viewMatrix * vec4( agD, 0.0 ) ).xyz );
        directLight.visible = true;
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
  }
#endif

` + L.slice(b);
  L = L.replace(/&& defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS \)/, '');
  // Sun and hemisphere light come out of the frame block. As uniforms they are vectors in view space, so every lit program would
  // upload all of them again for every camera of every frame (300 calls and 18 KB of boxed numbers per frame).
  const hemi = (x: string) => replaceOnce(x, 'hemisphereLights[ i ]', 'agHemi( UNROLLED_LOOP_INDEX )', 'hemisphere light');
  C.lights_fragment_begin = hemi(L);
  C.lights_pars_begin = AG_COMMON + replaceOnce(hemi(C.lights_pars_begin), 'uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];', `uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	HemisphereLight agHemi( int i ) {
	#if NUM_HEMI_LIGHTS > 1
		if ( i > 0 ) return hemisphereLights[ i ];
	#endif
		return HemisphereLight( viewMatrix[ 1 ].xyz, agSky.rgb, agGround.rgb );
	}`, 'hemisphere uniforms');

  // additive built-ins must fade out in fog instead of picking up its colour
  const proto = THREE.Material.prototype as unknown as { onBeforeCompile: (this: THREE.Material, s: { fragmentShader: string }) => void; customProgramCacheKey: (this: THREE.Material) => string };
  const base = function (this: THREE.Material, shader: { fragmentShader: string }) {
    if (this.blending === THREE.AdditiveBlending) shader.fragmentShader = '#define AG_ADDITIVE\n' + shader.fragmentShader;
  };
  proto.onBeforeCompile = base;
  proto.customProgramCacheKey = function (this: THREE.Material) {
    return this.onBeforeCompile === base ? (this.blending === THREE.AdditiveBlending ? 'ag+' : 'ag') : this.onBeforeCompile.toString();
  };
  void replaceOnce;
}

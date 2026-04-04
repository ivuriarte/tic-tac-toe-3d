#!/usr/bin/env python3
"""Generate TicTacToe3D.xcodeproj/project.pbxproj"""

import os, uuid, hashlib

def uid(name):
    return hashlib.md5(name.encode()).hexdigest()[:24].upper()

project_root = os.path.dirname(os.path.abspath(__file__))
xcodeproj_dir = os.path.join(project_root, "TicTacToe3D.xcodeproj")
os.makedirs(xcodeproj_dir, exist_ok=True)

# File references
swift_files = [
    "TicTacToe3DApp.swift",
    "ContentView.swift",
    "GameScene.swift",
    "GameLogic.swift",
    "AudioManager.swift",
]

assets = "Assets.xcassets"

# Generate UIDs
proj_uid  = uid("project")
main_grp  = uid("mainGroup")
src_grp   = uid("srcGroup")
prod_grp  = uid("productsGroup")
target_uid = uid("target")
app_uid   = uid("app_product")
cfg_list_proj = uid("configListProj")
cfg_list_tgt  = uid("configListTgt")
cfg_debug_proj = uid("cfgDebugProj")
cfg_release_proj = uid("cfgReleaseProj")
cfg_debug_tgt = uid("cfgDebugTgt")
cfg_release_tgt = uid("cfgReleaseTgt")
sources_phase = uid("sourcesPhase")
resources_phase = uid("resourcesPhase")
frameworks_phase = uid("frameworksPhase")

file_refs = {}
build_files_src = {}
build_files_res = {}

for f in swift_files:
    file_refs[f] = uid(f"fileref_{f}")
    build_files_src[f] = uid(f"build_{f}")

file_refs[assets] = uid(f"fileref_{assets}")
build_files_res[assets] = uid(f"build_{assets}")

# Build the pbxproj
pbx = """// !$*UTF8*$!
{
    archiveVersion = 1;
    classes = {
    };
    objectVersion = 56;
    objects = {

"""

# PBXBuildFile
for f in swift_files:
    pbx += f'        {build_files_src[f]} /* {f} in Sources */ = {{isa = PBXBuildFile; fileRef = {file_refs[f]} /* {f} */; }};\n'
pbx += f'        {build_files_res[assets]} /* {assets} in Resources */ = {{isa = PBXBuildFile; fileRef = {file_refs[assets]} /* {assets} */; }};\n'

# PBXFileReference
for f in swift_files:
    pbx += f'        {file_refs[f]} /* {f} */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = {f}; sourceTree = "<group>"; }};\n'
pbx += f'        {file_refs[assets]} /* {assets} */ = {{isa = PBXFileReference; lastKnownFileType = folder.assetcatalog; path = {assets}; sourceTree = "<group>"; }};\n'
pbx += f'        {app_uid} /* TicTacToe3D.app */ = {{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = TicTacToe3D.app; sourceTree = BUILT_PRODUCTS_DIR; }};\n'

# PBXGroup - main
pbx += f"""        {main_grp} = {{
            isa = PBXGroup;
            children = (
                {src_grp} /* TicTacToe3D */,
                {prod_grp} /* Products */,
            );
            sourceTree = "<group>";
        }};
"""

# PBXGroup - source
children_str = ",\n                ".join([f'{file_refs[f]} /* {f} */' for f in swift_files] + [f'{file_refs[assets]} /* {assets} */'])
pbx += f"""        {src_grp} /* TicTacToe3D */ = {{
            isa = PBXGroup;
            children = (
                {children_str},
            );
            path = TicTacToe3D;
            sourceTree = "<group>";
        }};
"""

# PBXGroup - products
pbx += f"""        {prod_grp} /* Products */ = {{
            isa = PBXGroup;
            children = (
                {app_uid} /* TicTacToe3D.app */,
            );
            name = Products;
            sourceTree = "<group>";
        }};
"""

# PBXNativeTarget
src_build_files = ",\n                ".join([f'{build_files_src[f]} /* {f} in Sources */' for f in swift_files])
pbx += f"""        {target_uid} /* TicTacToe3D */ = {{
            isa = PBXNativeTarget;
            buildConfigurationList = {cfg_list_tgt} /* Build configuration list for PBXNativeTarget "TicTacToe3D" */;
            buildPhases = (
                {sources_phase} /* Sources */,
                {resources_phase} /* Resources */,
                {frameworks_phase} /* Frameworks */,
            );
            buildRules = (
            );
            dependencies = (
            );
            name = TicTacToe3D;
            productName = TicTacToe3D;
            productReference = {app_uid} /* TicTacToe3D.app */;
            productType = "com.apple.product-type.application";
        }};
"""

# PBXProject
pbx += f"""        {proj_uid} /* Project object */ = {{
            isa = PBXProject;
            attributes = {{
                BuildIndependentTargetsInParallel = 1;
                LastSwiftUpdateCheck = 1540;
                LastUpgradeCheck = 1540;
            }};
            buildConfigurationList = {cfg_list_proj} /* Build configuration list for PBXProject "TicTacToe3D" */;
            compatibilityVersion = "Xcode 14.0";
            developmentRegion = en;
            hasScannedForEncodings = 0;
            knownRegions = (
                en,
                Base,
            );
            mainGroup = {main_grp};
            productRefGroup = {prod_grp} /* Products */;
            projectDirPath = "";
            projectRoot = "";
            targets = (
                {target_uid} /* TicTacToe3D */,
            );
        }};
"""

# PBXSourcesBuildPhase
pbx += f"""        {sources_phase} /* Sources */ = {{
            isa = PBXSourcesBuildPhase;
            buildActionMask = 2147483647;
            files = (
                {src_build_files},
            );
            runOnlyForDeploymentPostprocessing = 0;
        }};
"""

# PBXResourcesBuildPhase
pbx += f"""        {resources_phase} /* Resources */ = {{
            isa = PBXResourcesBuildPhase;
            buildActionMask = 2147483647;
            files = (
                {build_files_res[assets]} /* {assets} in Resources */,
            );
            runOnlyForDeploymentPostprocessing = 0;
        }};
"""

# PBXFrameworksBuildPhase
pbx += f"""        {frameworks_phase} /* Frameworks */ = {{
            isa = PBXFrameworksBuildPhase;
            buildActionMask = 2147483647;
            files = (
            );
            runOnlyForDeploymentPostprocessing = 0;
        }};
"""

# XCBuildConfiguration - Project Debug
pbx += f"""        {cfg_debug_proj} /* Debug */ = {{
            isa = XCBuildConfiguration;
            buildSettings = {{
                ALWAYS_SEARCH_USER_PATHS = NO;
                ASSETCATALOG_COMPILER_GENERATE_SWIFT_ASSET_SYMBOL_EXTENSIONS = YES;
                CLANG_ANALYZER_NONNULL = YES;
                CLANG_CXX_LANGUAGE_STANDARD = "gnu++20";
                CLANG_ENABLE_MODULES = YES;
                CLANG_ENABLE_OBJC_ARC = YES;
                COPY_PHASE_STRIP = NO;
                DEBUG_INFORMATION_FORMAT = dwarf;
                ENABLE_STRICT_OBJC_MSGSEND = YES;
                ENABLE_TESTABILITY = YES;
                GCC_DYNAMIC_NO_PIC = NO;
                GCC_OPTIMIZATION_LEVEL = 0;
                GCC_PREPROCESSOR_DEFINITIONS = (
                    "DEBUG=1",
                    "$(inherited)",
                );
                GCC_WARN_ABOUT_RETURN_TYPE = YES_ERROR;
                GCC_WARN_UNINITIALIZED_AUTOS = YES_AGGRESSIVE;
                IPHONEOS_DEPLOYMENT_TARGET = 17.0;
                MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;
                ONLY_ACTIVE_ARCH = YES;
                SDKROOT = iphoneos;
                SWIFT_ACTIVE_COMPILATION_CONDITIONS = "$(inherited) DEBUG";
                SWIFT_OPTIMIZATION_LEVEL = "-Onone";
            }};
            name = Debug;
        }};
"""

# XCBuildConfiguration - Project Release
pbx += f"""        {cfg_release_proj} /* Release */ = {{
            isa = XCBuildConfiguration;
            buildSettings = {{
                ALWAYS_SEARCH_USER_PATHS = NO;
                ASSETCATALOG_COMPILER_GENERATE_SWIFT_ASSET_SYMBOL_EXTENSIONS = YES;
                CLANG_ANALYZER_NONNULL = YES;
                CLANG_CXX_LANGUAGE_STANDARD = "gnu++20";
                CLANG_ENABLE_MODULES = YES;
                CLANG_ENABLE_OBJC_ARC = YES;
                COPY_PHASE_STRIP = NO;
                DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
                ENABLE_NS_ASSERTIONS = NO;
                ENABLE_STRICT_OBJC_MSGSEND = YES;
                GCC_WARN_ABOUT_RETURN_TYPE = YES_ERROR;
                GCC_WARN_UNINITIALIZED_AUTOS = YES_AGGRESSIVE;
                IPHONEOS_DEPLOYMENT_TARGET = 17.0;
                MTL_ENABLE_DEBUG_INFO = NO;
                SDKROOT = iphoneos;
                SWIFT_COMPILATION_MODE = wholemodule;
                VALIDATE_PRODUCT = YES;
            }};
            name = Release;
        }};
"""

# XCBuildConfiguration - Target Debug
pbx += f"""        {cfg_debug_tgt} /* Debug */ = {{
            isa = XCBuildConfiguration;
            buildSettings = {{
                ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
                ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor;
                CODE_SIGN_STYLE = Automatic;
                CURRENT_PROJECT_VERSION = 1;
                DEVELOPMENT_TEAM = "";
                GENERATE_INFOPLIST_FILE = YES;
                INFOPLIST_KEY_CFBundleDisplayName = "3D Tic-Tac-Toe";
                INFOPLIST_KEY_LSApplicationCategoryType = "public.app-category.games";
                INFOPLIST_KEY_UIApplicationSceneManifest_Generation = YES;
                INFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents = YES;
                INFOPLIST_KEY_UILaunchScreen_Generation = YES;
                INFOPLIST_KEY_UIStatusBarHidden = YES;
                INFOPLIST_KEY_UISupportedInterfaceOrientations = UIInterfaceOrientationPortrait;
                INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad = "UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight";
                MARKETING_VERSION = 1.0;
                PRODUCT_BUNDLE_IDENTIFIER = com.ivuriarte.tictactoe3d;
                PRODUCT_NAME = "$(TARGET_NAME)";
                SUPPORTED_PLATFORMS = "iphoneos iphonesimulator";
                SUPPORTS_MACCATALYST = NO;
                SWIFT_EMIT_LOC_STRINGS = YES;
                SWIFT_VERSION = 5.0;
                TARGETED_DEVICE_FAMILY = "1,2";
            }};
            name = Debug;
        }};
"""

# XCBuildConfiguration - Target Release
pbx += f"""        {cfg_release_tgt} /* Release */ = {{
            isa = XCBuildConfiguration;
            buildSettings = {{
                ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
                ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor;
                CODE_SIGN_STYLE = Automatic;
                CURRENT_PROJECT_VERSION = 1;
                DEVELOPMENT_TEAM = "";
                GENERATE_INFOPLIST_FILE = YES;
                INFOPLIST_KEY_CFBundleDisplayName = "3D Tic-Tac-Toe";
                INFOPLIST_KEY_LSApplicationCategoryType = "public.app-category.games";
                INFOPLIST_KEY_UIApplicationSceneManifest_Generation = YES;
                INFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents = YES;
                INFOPLIST_KEY_UILaunchScreen_Generation = YES;
                INFOPLIST_KEY_UIStatusBarHidden = YES;
                INFOPLIST_KEY_UISupportedInterfaceOrientations = UIInterfaceOrientationPortrait;
                INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad = "UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight";
                MARKETING_VERSION = 1.0;
                PRODUCT_BUNDLE_IDENTIFIER = com.ivuriarte.tictactoe3d;
                PRODUCT_NAME = "$(TARGET_NAME)";
                SUPPORTED_PLATFORMS = "iphoneos iphonesimulator";
                SUPPORTS_MACCATALYST = NO;
                SWIFT_EMIT_LOC_STRINGS = YES;
                SWIFT_VERSION = 5.0;
                TARGETED_DEVICE_FAMILY = "1,2";
            }};
            name = Release;
        }};
"""

# XCConfigurationList - Project
pbx += f"""        {cfg_list_proj} /* Build configuration list for PBXProject "TicTacToe3D" */ = {{
            isa = XCConfigurationList;
            buildConfigurations = (
                {cfg_debug_proj} /* Debug */,
                {cfg_release_proj} /* Release */,
            );
            defaultConfigurationIsVisible = 0;
            defaultConfigurationName = Release;
        }};
"""

# XCConfigurationList - Target
pbx += f"""        {cfg_list_tgt} /* Build configuration list for PBXNativeTarget "TicTacToe3D" */ = {{
            isa = XCConfigurationList;
            buildConfigurations = (
                {cfg_debug_tgt} /* Debug */,
                {cfg_release_tgt} /* Release */,
            );
            defaultConfigurationIsVisible = 0;
            defaultConfigurationName = Release;
        }};
"""

pbx += f"""    }};
    rootObject = {proj_uid} /* Project object */;
}}
"""

with open(os.path.join(xcodeproj_dir, "project.pbxproj"), "w") as f:
    f.write(pbx)

print("Generated TicTacToe3D.xcodeproj/project.pbxproj")

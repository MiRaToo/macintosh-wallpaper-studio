#import <Foundation/Foundation.h>

typedef NS_ENUM(NSUInteger, MCSWallImportResult) {
    MCSWallAdded, MCSWallRenamed, MCSWallExisting, MCSWallFull
};

/// An in-memory draft of the screen saver options. Index zero is always the
/// built-in tour. Only the panel's Save action persists a snapshot.
@interface MCSWallLibrary : NSObject
- (instancetype)initWithSnapshot:(NSData *)snapshot legacyArt:(NSString *)legacyArt filename:(NSString *)filename;
@property (readonly) NSArray<NSString *> *names;
@property (readonly) NSString *currentArtwork;
@property (readonly) NSData *snapshot;
@property (nonatomic) NSUInteger selection;
- (MCSWallImportResult)addSettings:(NSString *)settings filename:(NSString *)filename;
- (BOOL)removeSelection;
@end

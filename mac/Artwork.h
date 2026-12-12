#import <Foundation/Foundation.h>

@interface MCSWallArtwork : NSObject
+ (nullable NSString *)importPage:(nonnull NSString *)page bundle:(nonnull NSBundle *)bundle;
+ (nullable NSString *)playerInBundle:(nonnull NSBundle *)bundle settings:(nullable NSString *)settings;
@end
